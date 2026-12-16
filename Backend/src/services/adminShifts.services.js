const { Op } = require("sequelize")
const db = require("../config/database")
const { Shift, ShiftTrip, Trip, Route, Line, User, Vehicle, VehicleStatusLog } = require("../models")
const HttpError = require("../utils/HttpError")
const driverTripsService = require("./driverTrips.services")
const shiftsService = require("./shifts.services")
const incidentsService = require("./incidents.services")
const operationSettingsService = require("./operationSettings.services")
const vehicleStatusService = require("./vehicleStatus.services")
const driverNotificationsService = require("./driverNotifications.services")
const { paginationOffset, buildPagination } = require("../utils/pagination")
const { vehicleStatusLabels, vehicleStatusesForTrips } = require("../config/operation")

const MAX_SHIFT_HOURS = 16

const driverAttributes = ["id", "name", "driverCode", "status"]

const toDate = (value) => (value instanceof Date ? value : new Date(value))

const overlapWhere = (start, end) => ({
    plannedStartAt: { [Op.lt]: end },
    plannedEndAt: { [Op.gt]: start }
})

class AdminShiftsService {
    async listShifts({ driverId, vehicleId, status, from, to, page, limit }) {
        const where = {}

        if (driverId) where.driverId = driverId
        if (vehicleId) where.vehicleId = vehicleId
        if (status) where.status = status
        if (from) where.plannedEndAt = { [Op.gte]: from }
        if (to) where.plannedStartAt = { [Op.lte]: to }

        const { rows, count } = await Shift.findAndCountAll({
            where,
            include: [
                { model: Vehicle, as: "vehicle", required: true },
                { model: User, as: "driver", attributes: driverAttributes, paranoid: false }
            ],
            order: [["plannedStartAt", "ASC"], ["id", "ASC"]],
            limit,
            offset: paginationOffset({ page, limit }),
            distinct: true
        })

        const plannedTripsByShift = await shiftsService.findPlannedTrips(rows.map((shift) => shift.id))
        const toleranceMinutes = await operationSettingsService.getDelayToleranceMinutes()

        return {
            items: rows.map((shift) => ({
                ...shiftsService.formatSummary(shift, plannedTripsByShift.get(shift.id) ?? [], toleranceMinutes),
                driver: this.formatDriver(shift.driver)
            })),
            pagination: buildPagination({ page, limit }, count),
            toleranceMinutes
        }
    }

    async getShift(shiftId) {
        const shift = await driverTripsService.loadShift({ id: shiftId })

        if (!shift) {
            throw new HttpError(404, "No encontramos ese turno.")
        }

        const [driver, toleranceMinutes, incidents, vehicleReports] = await Promise.all([
            User.findByPk(shift.driverId, { attributes: driverAttributes, paranoid: false }),
            operationSettingsService.getDelayToleranceMinutes(),
            incidentsService.findShiftIncidents(shift.id),
            VehicleStatusLog.findAll({
                where: { shiftId: shift.id },
                order: [["createdAt", "ASC"], ["id", "ASC"]]
            })
        ])

        return {
            ...driverTripsService.formatShift(shift, toleranceMinutes),
            driver: this.formatDriver(driver),
            editable: shift.status === "planned",
            justifications: {
                start: shift.startJustification
                    ? { text: shift.startJustification, justifiedAt: shift.startJustifiedAt }
                    : null,
                end: shift.endJustification
                    ? { text: shift.endJustification, justifiedAt: shift.endJustifiedAt }
                    : null
            },
            incidents: incidents.map((incident) => incidentsService.formatIncident(incident)),
            vehicleReports: vehicleReports.map((log) => vehicleStatusService.formatLog(log))
        }
    }

    async createShift({ driverId, vehicleId, plannedStartAt, plannedEndAt, trips }) {
        const start = toDate(plannedStartAt)
        const end = toDate(plannedEndAt)

        this.assertShiftSchedule(start, end)

        const plannedTrips = await this.buildPlannedTrips(trips, start, end)

        const shift = await db.transaction(async (transaction) => {
            await this.assertDriverAvailable(driverId, start, end, null, transaction)
            await this.assertVehicleAvailable(vehicleId, start, end, null, transaction)

            const created = await Shift.create({
                driverId,
                vehicleId,
                plannedStartAt: start,
                plannedEndAt: end
            }, { transaction })

            await ShiftTrip.bulkCreate(
                plannedTrips.map((plannedTrip) => ({ ...plannedTrip, shiftId: created.id })),
                { transaction }
            )

            return created
        })

        await driverNotificationsService.notifyShiftAssigned(shift.id)

        return this.getShift(shift.id)
    }

    async updateShift(shiftId, changes) {
        const shift = await Shift.findByPk(shiftId, {
            include: [{ model: ShiftTrip, as: "plannedTrips", include: [{ model: Trip, as: "trip" }] }],
            order: [[{ model: ShiftTrip, as: "plannedTrips" }, "position", "ASC"]]
        })

        if (!shift) {
            throw new HttpError(404, "No encontramos ese turno.")
        }

        this.assertEditable(shift)

        const before = await driverNotificationsService.snapshotShift(shift.id)

        const driverId = changes.driverId ?? shift.driverId
        const vehicleId = changes.vehicleId ?? shift.vehicleId
        const start = changes.plannedStartAt ? toDate(changes.plannedStartAt) : shift.plannedStartAt
        const end = changes.plannedEndAt ? toDate(changes.plannedEndAt) : shift.plannedEndAt
        const scheduleChanged = Boolean(changes.plannedStartAt || changes.plannedEndAt)

        this.assertShiftSchedule(start, end)

        const tripInput = changes.trips ?? shift.plannedTrips.map((plannedTrip) => ({
            routeId: plannedTrip.routeId,
            plannedStartAt: plannedTrip.plannedStartAt,
            plannedEndAt: plannedTrip.plannedEndAt
        }))
        const plannedTrips = await this.buildPlannedTrips(tripInput, start, end, {
            requireActiveRoutes: Boolean(changes.trips)
        })

        await db.transaction(async (transaction) => {
            if (changes.driverId || scheduleChanged) {
                await this.assertDriverAvailable(driverId, start, end, shift.id, transaction)
            }

            if (changes.vehicleId || scheduleChanged) {
                await this.assertVehicleAvailable(vehicleId, start, end, shift.id, transaction)
            }

            await shift.update({
                driverId,
                vehicleId,
                plannedStartAt: start,
                plannedEndAt: end
            }, { transaction })

            if (changes.trips) {
                await ShiftTrip.destroy({ where: { shiftId: shift.id }, transaction })
                await ShiftTrip.bulkCreate(
                    plannedTrips.map((plannedTrip) => ({ ...plannedTrip, shiftId: shift.id })),
                    { transaction }
                )
            }
        })

        await driverNotificationsService.notifyShiftUpdated(before)

        return this.getShift(shift.id)
    }

    async deleteShift(shiftId) {
        const shift = await Shift.findByPk(shiftId, {
            include: [{ model: ShiftTrip, as: "plannedTrips", include: [{ model: Trip, as: "trip" }] }]
        })

        if (!shift) {
            throw new HttpError(404, "No encontramos ese turno.")
        }

        this.assertEditable(shift)

        const before = await driverNotificationsService.snapshotShift(shift.id)

        await db.transaction(async (transaction) => {
            await ShiftTrip.destroy({ where: { shiftId: shift.id }, transaction })
            await shift.destroy({ transaction })
        })

        await driverNotificationsService.notifyShiftRemoved(before)

        return { id: shift.id }
    }

    async getSettings() {
        return {
            delayToleranceMinutes: await operationSettingsService.getDelayToleranceMinutes()
        }
    }

    async updateSettings({ delayToleranceMinutes }) {
        await operationSettingsService.setDelayToleranceMinutes(delayToleranceMinutes)

        return this.getSettings()
    }

    assertEditable(shift) {
        if (shift.status !== "planned" || shift.plannedTrips.some((plannedTrip) => plannedTrip.trip)) {
            throw new HttpError(409, "Solo se pueden modificar turnos que aún no comienzan.")
        }
    }

    assertShiftSchedule(start, end) {
        if (end <= start) {
            throw new HttpError(400, "El término del turno debe ser posterior a su inicio.")
        }

        if (end - start > MAX_SHIFT_HOURS * 3600000) {
            throw new HttpError(400, `Un turno puede durar como máximo ${MAX_SHIFT_HOURS} horas.`)
        }

        if (end <= new Date()) {
            throw new HttpError(400, "No se pueden asignar turnos que ya terminaron.")
        }
    }

    async buildPlannedTrips(trips, shiftStart, shiftEnd, { requireActiveRoutes = true } = {}) {
        const routeIds = [...new Set(trips.map((trip) => Number(trip.routeId)))]
        const routes = await Route.findAll({
            where: { id: routeIds },
            include: [{ model: Line, as: "line", required: true }]
        })
        const routesById = new Map(routes.map((route) => [route.id, route]))
        let previousEnd = null

        return trips.map((trip, index) => {
            const position = index + 1
            const route = routesById.get(Number(trip.routeId))

            if (!route) {
                throw new HttpError(404, `No encontramos el recorrido del viaje ${position}.`, { position })
            }

            if (requireActiveRoutes && (route.status !== "active" || route.line.status === "inactive")) {
                throw new HttpError(
                    409,
                    `El recorrido ${route.name} de la línea ${route.line.code} está desactivado y no se puede asignar.`,
                    { position }
                )
            }

            const start = toDate(trip.plannedStartAt)
            const end = trip.plannedEndAt ? toDate(trip.plannedEndAt) : null

            if (start < shiftStart || start >= shiftEnd) {
                throw new HttpError(400, `El viaje ${position} debe comenzar dentro del horario del turno.`, { position })
            }

            if (end && (end <= start || end > shiftEnd)) {
                throw new HttpError(
                    400,
                    `El término del viaje ${position} debe ser posterior a su inicio y no superar el fin del turno.`,
                    { position }
                )
            }

            if (previousEnd && start < previousEnd) {
                throw new HttpError(
                    400,
                    `El viaje ${position} debe comenzar después del anterior. Ordena los viajes según su horario.`,
                    { position }
                )
            }

            previousEnd = end ?? start

            return {
                routeId: route.id,
                position,
                plannedStartAt: start,
                plannedEndAt: end
            }
        })
    }

    async assertDriverAvailable(driverId, start, end, excludeShiftId, transaction) {
        const driver = await User.findOne({ where: { id: driverId, role: "driver" }, transaction })

        if (!driver) {
            throw new HttpError(404, "No encontramos ese conductor.", { field: "driverId" })
        }

        if (driver.status !== "active") {
            throw new HttpError(409, `${driver.name} no está habilitado para recibir turnos.`, { field: "driverId" })
        }

        const overlapping = await Shift.findOne({
            where: {
                driverId,
                ...overlapWhere(start, end),
                ...(excludeShiftId && { id: { [Op.ne]: excludeShiftId } })
            },
            transaction
        })

        if (overlapping) {
            throw new HttpError(409, `${driver.name} ya tiene un turno en ese horario.`, {
                field: "driverId",
                conflictingShiftId: overlapping.id
            })
        }
    }

    async assertVehicleAvailable(vehicleId, start, end, excludeShiftId, transaction) {
        const vehicle = await Vehicle.findByPk(vehicleId, { transaction })

        if (!vehicle) {
            throw new HttpError(404, "No encontramos ese vehículo.", { field: "vehicleId" })
        }

        if (!vehicle.enabled) {
            throw new HttpError(409, `El vehículo ${vehicle.code} está deshabilitado.`, { field: "vehicleId" })
        }

        if (!vehicleStatusesForTrips.includes(vehicle.status)) {
            const statusLabel = (vehicleStatusLabels[vehicle.status] ?? vehicle.status).toLowerCase()
            throw new HttpError(409, `El vehículo ${vehicle.code} no se puede asignar porque está ${statusLabel}.`, {
                field: "vehicleId"
            })
        }

        const overlapping = await Shift.findOne({
            where: {
                vehicleId,
                ...overlapWhere(start, end),
                ...(excludeShiftId && { id: { [Op.ne]: excludeShiftId } })
            },
            transaction
        })

        if (overlapping) {
            throw new HttpError(409, `El vehículo ${vehicle.code} ya tiene un turno en ese horario.`, {
                field: "vehicleId",
                conflictingShiftId: overlapping.id
            })
        }
    }

    formatDriver(driver) {
        if (!driver) return null

        return {
            id: driver.id,
            name: driver.name,
            driverCode: driver.driverCode,
            status: driver.status
        }
    }
}

module.exports = new AdminShiftsService()
