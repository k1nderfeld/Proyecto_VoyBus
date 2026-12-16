const { Op } = require("sequelize")
const db = require("../config/database")
const { Shift, ShiftTrip, Trip, Vehicle, VehicleStatusLog } = require("../models")
const HttpError = require("../utils/HttpError")
const driverTripsService = require("./driverTrips.services")
const incidentsService = require("./incidents.services")
const operationSettingsService = require("./operationSettings.services")
const vehicleStatusService = require("./vehicleStatus.services")
const { buildShiftCompliance } = require("../utils/shiftCompliance")
const { paginationOffset, buildPagination } = require("../utils/pagination")
const { operationConfig, shiftStatusLabels, vehicleStatusLabels } = require("../config/operation")

// Cumplimiento de turnos y registro del estado del vehículo (VEH-03).

const addMinutes = (date, minutes) => new Date(new Date(date).getTime() + minutes * 60000)

class ShiftsService {
    // "upcoming": turnos en curso o que todavía se pueden iniciar, del más próximo al más lejano.
    // "past": turnos finalizados o que ya no se pueden iniciar, del más reciente al más antiguo.
    async listShifts(driverId, { scope, page, limit }) {
        const closedBefore = addMinutes(new Date(), -operationConfig.shiftTripWindowMinutes)
        const upcoming = scope !== "past"
        const where = upcoming
            ? {
                driverId,
                [Op.or]: [
                    { status: "in_progress" },
                    { status: "planned", plannedEndAt: { [Op.gte]: closedBefore } }
                ]
            }
            : {
                driverId,
                [Op.or]: [
                    { status: "finished" },
                    { status: "planned", plannedEndAt: { [Op.lt]: closedBefore } }
                ]
            }

        const { rows, count } = await Shift.findAndCountAll({
            where,
            include: [{ model: Vehicle, as: "vehicle", required: true }],
            order: [["plannedStartAt", upcoming ? "ASC" : "DESC"], ["id", "ASC"]],
            limit,
            offset: paginationOffset({ page, limit })
        })

        const plannedTripsByShift = await this.findPlannedTrips(rows.map((shift) => shift.id))
        const toleranceMinutes = await operationSettingsService.getDelayToleranceMinutes()

        return {
            items: rows.map((shift) =>
                this.formatSummary(shift, plannedTripsByShift.get(shift.id) ?? [], toleranceMinutes)
            ),
            pagination: buildPagination({ page, limit }, count),
            toleranceMinutes
        }
    }

    async getShift(driverId, shiftId) {
        const shift = await this.findDriverShift(driverId, shiftId)
        const toleranceMinutes = await operationSettingsService.getDelayToleranceMinutes()
        const [incidents, vehicleReports] = await Promise.all([
            incidentsService.findShiftIncidents(shift.id),
            VehicleStatusLog.findAll({
                where: { shiftId: shift.id },
                order: [["createdAt", "ASC"], ["id", "ASC"]]
            })
        ])

        return {
            ...driverTripsService.formatShift(shift, toleranceMinutes),
            incidents: incidents.map((incident) => incidentsService.formatIncident(incident)),
            vehicleReports: vehicleReports.map((log) => vehicleStatusService.formatLog(log))
        }
    }

    // Registra la hora real de inicio y el estado en que el conductor recibe el vehículo.
    // Si lo informa fuera de servicio, el turno comienza igual, pero no podrá iniciar viajes con él.
    async startShift(driverId, shiftId, { vehicleStatus, notes }) {
        const shift = await this.findDriverShift(driverId, shiftId)
        const now = new Date()

        if (shift.status === "in_progress") {
            throw new HttpError(409, "Este turno ya está en curso.")
        }

        if (shift.status === "finished") {
            throw new HttpError(409, "Este turno ya finalizó.")
        }

        const window = driverTripsService.tripWindow(shift)

        if (now < window.from) {
            throw new HttpError(409, "Todavía no puedes iniciar este turno.", { availableFrom: window.from })
        }

        if (now > window.until) {
            throw new HttpError(409, "El horario de este turno ya terminó.", { availableUntil: window.until })
        }

        const startedShift = await Shift.findOne({ where: { driverId, status: "in_progress" } })

        if (startedShift) {
            throw new HttpError(409, "Ya tienes un turno en curso. Finalízalo antes de iniciar otro.", {
                currentShiftId: startedShift.id
            })
        }

        if (!shift.vehicle.enabled) {
            throw new HttpError(409, `El vehículo ${shift.vehicle.code} está deshabilitado. Comunícate con el administrador.`)
        }

        // El estado "en mantenimiento" lo asigna el administrador: el conductor no puede reemplazarlo.
        if (shift.vehicle.status === "maintenance") {
            throw new HttpError(409, `El vehículo ${shift.vehicle.code} está en mantenimiento. Comunícate con el administrador.`)
        }

        await db.transaction(async (transaction) => {
            await shift.update({
                status: "in_progress",
                actualStartAt: now,
                startVehicleStatus: vehicleStatus,
                startVehicleNotes: notes || null
            }, { transaction })

            await vehicleStatusService.record(shift.vehicle, {
                status: vehicleStatus,
                notes,
                source: "shift_start",
                reportedById: driverId,
                shiftId: shift.id
            }, transaction)
        })

        return this.getShift(driverId, shift.id)
    }

    // Registra la hora real de término y el estado en que el conductor entrega el vehículo.
    // Los viajes planificados que no se iniciaron quedan como no realizados.
    async finishShift(driverId, shiftId, { vehicleStatus, notes }) {
        const shift = await this.findDriverShift(driverId, shiftId)

        if (shift.status === "planned") {
            throw new HttpError(409, "Este turno todavía no ha comenzado.")
        }

        if (shift.status === "finished") {
            throw new HttpError(409, "Este turno ya finalizó.")
        }

        const tripInProgress = await Trip.findOne({
            where: { driverId, status: "in_progress" },
            include: [{ model: ShiftTrip, as: "shiftTrip", required: true, where: { shiftId: shift.id } }]
        })

        if (tripInProgress) {
            throw new HttpError(409, "Finaliza el viaje en curso antes de terminar el turno.", {
                currentTripId: tripInProgress.id
            })
        }

        await db.transaction(async (transaction) => {
            await shift.update({
                status: "finished",
                actualEndAt: new Date(),
                endVehicleStatus: vehicleStatus,
                endVehicleNotes: notes || null
            }, { transaction })

            await vehicleStatusService.record(shift.vehicle, {
                status: vehicleStatus,
                notes,
                source: "shift_end",
                reportedById: driverId,
                shiftId: shift.id
            }, transaction)
        })

        return this.getShift(driverId, shift.id)
    }

    // La justificación se guarda aparte: las horas planificadas y reales no se modifican.
    // Se puede reemplazar mientras la situación siga siendo justificable.
    async addJustification(driverId, shiftId, { type, text }) {
        const shift = await this.findDriverShift(driverId, shiftId)
        const toleranceMinutes = await operationSettingsService.getDelayToleranceMinutes()
        const compliance = buildShiftCompliance(shift, shift.plannedTrips, toleranceMinutes)

        if (!compliance[type].canJustify) {
            throw new HttpError(409, type === "start"
                ? "Solo puedes justificar un inicio de turno con atraso o un turno que no se inició."
                : "Solo puedes justificar un término de turno anticipado.")
        }

        const now = new Date()

        await shift.update(type === "start"
            ? { startJustification: text, startJustifiedAt: now }
            : { endJustification: text, endJustifiedAt: now })

        return this.getShift(driverId, shift.id)
    }

    // Un turno de otro conductor responde igual que uno inexistente.
    async findDriverShift(driverId, shiftId) {
        const shift = await driverTripsService.loadShift({ id: shiftId, driverId })

        if (!shift) {
            throw new HttpError(404, "No encontramos ese turno entre tus asignaciones.")
        }

        return shift
    }

    async findPlannedTrips(shiftIds) {
        const byShift = new Map()

        if (!shiftIds.length) return byShift

        const plannedTrips = await ShiftTrip.findAll({
            where: { shiftId: shiftIds },
            include: [{ model: Trip, as: "trip" }],
            order: [["position", "ASC"]]
        })

        for (const plannedTrip of plannedTrips) {
            if (!byShift.has(plannedTrip.shiftId)) byShift.set(plannedTrip.shiftId, [])
            byShift.get(plannedTrip.shiftId).push(plannedTrip)
        }

        return byShift
    }

    formatSummary(shift, plannedTrips, toleranceMinutes) {
        const compliance = buildShiftCompliance(shift, plannedTrips, toleranceMinutes)

        return {
            id: shift.id,
            status: shift.status,
            statusLabel: shiftStatusLabels[shift.status] ?? shift.status,
            plannedStartAt: shift.plannedStartAt,
            plannedEndAt: shift.plannedEndAt,
            actualStartAt: shift.actualStartAt ?? null,
            actualEndAt: shift.actualEndAt ?? null,
            vehicle: {
                id: shift.vehicle.id,
                code: shift.vehicle.code,
                plate: shift.vehicle.plate,
                status: shift.vehicle.status,
                statusLabel: vehicleStatusLabels[shift.vehicle.status] ?? shift.vehicle.status
            },
            compliance: {
                start: compliance.start,
                end: compliance.end,
                ...compliance.summary
            }
        }
    }
}

module.exports = new ShiftsService()
