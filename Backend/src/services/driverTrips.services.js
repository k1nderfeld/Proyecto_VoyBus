const { Op, UniqueConstraintError } = require("sequelize")
const db = require("../config/database")
const { Shift, ShiftTrip, Trip, Route, Line, Vehicle, TripLink, StopRequest } = require("../models")
const HttpError = require("../utils/HttpError")
const tripsService = require("./trips.services")
const operationSettingsService = require("./operationSettings.services")
const { formatLine, formatRoute, formatStopSummary } = require("../utils/networkFormat")
const { getPassedPosition, positionFromLocation } = require("../utils/tripProgress")
const { buildShiftCompliance } = require("../utils/shiftCompliance")
const {
    operationConfig,
    tripStatusLabels,
    shiftStatusLabels,
    plannedTripStatusLabels,
    vehicleStatusLabels,
    vehicleStatusesForTrips,
    locationIgnoredLabels,
    staleLocationNotice
} = require("../config/operation")

// Gestión del viaje y ubicación GPS del conductor (VEH-01).

const addMinutes = (date, minutes) => new Date(new Date(date).getTime() + minutes * 60000)

const routeInclude = {
    model: Route,
    as: "route",
    required: true,
    include: [{ model: Line, as: "line", required: true }]
}

const vehicleInclude = { model: Vehicle, as: "vehicle", required: true }

// La hora informada por el teléfono no puede quedar en el futuro respecto del servidor.
const normalizeRecordedAt = (value, now) => {
    if (!value) return now

    const date = new Date(value)

    if (Number.isNaN(date.getTime()) || date > now) return now

    return date
}

const isInaccurate = (accuracy) =>
    accuracy != null && accuracy > operationConfig.maxLocationAccuracyMeters

class DriverTripsService {
    // Turno vigente: el del viaje en curso, el turno ya iniciado o, si no hay, el próximo que aún no termina.
    async getAssignment(driverId) {
        const shift = await this.findCurrentShift(driverId)

        if (!shift) return null

        const toleranceMinutes = await operationSettingsService.getDelayToleranceMinutes()

        return this.formatShift(shift, toleranceMinutes)
    }

    async getCurrentTrip(driverId) {
        const trip = await this.findInProgressTrip(driverId)

        if (!trip) return null

        const routeStops = await tripsService.findRouteStops(trip.routeId)

        return this.formatTrip(trip, routeStops)
    }

    // Inicia un viaje planificado del turno. La primera ubicación es obligatoria: sin ella el vehículo
    // no aparece en el mapa ni se puede calcular su avance.
    async startTrip(driverId, { shiftTripId, location }) {
        const plannedTrip = await ShiftTrip.findByPk(shiftTripId, {
            include: [
                { model: Shift, as: "shift", required: true, include: [vehicleInclude] },
                routeInclude,
                { model: Trip, as: "trip" }
            ]
        })

        // Un viaje de otro conductor responde igual que uno inexistente.
        if (!plannedTrip || plannedTrip.shift.driverId !== driverId) {
            throw new HttpError(404, "No encontramos ese viaje entre tus turnos asignados.")
        }

        const { shift, route } = plannedTrip
        const { vehicle } = shift
        const now = new Date()

        if (shift.status === "finished") {
            throw new HttpError(409, "El turno de este viaje ya finalizó.")
        }

        // VEH-03: al iniciar el turno se registra el estado en que se recibe el vehículo.
        if (shift.status !== "in_progress") {
            throw new HttpError(409, "Debes iniciar el turno antes de comenzar sus viajes.", {
                shiftId: shift.id
            })
        }

        if (plannedTrip.trip) {
            throw new HttpError(409, plannedTrip.trip.status === "in_progress"
                ? "Este viaje ya está en curso."
                : "Este viaje ya se realizó.")
        }

        const window = this.tripWindow(shift)

        if (now < window.from) {
            throw new HttpError(409, "Todavía no puedes iniciar los viajes de este turno.", {
                availableFrom: window.from
            })
        }

        if (now > window.until) {
            throw new HttpError(409, "El horario de este turno ya terminó.", {
                availableUntil: window.until
            })
        }

        const currentTrip = await Trip.findOne({ where: { driverId, status: "in_progress" } })

        if (currentTrip) {
            throw new HttpError(409, "Ya tienes un viaje en curso. Finalízalo antes de iniciar otro.", {
                currentTripId: currentTrip.id
            })
        }

        if (!vehicle.enabled) {
            throw new HttpError(409, `El vehículo ${vehicle.code} está deshabilitado. Comunícate con el administrador.`)
        }

        if (!vehicleStatusesForTrips.includes(vehicle.status)) {
            const statusLabel = (vehicleStatusLabels[vehicle.status] ?? vehicle.status).toLowerCase()
            throw new HttpError(409, `El vehículo ${vehicle.code} no puede iniciar viajes porque está ${statusLabel}.`)
        }

        const vehicleTrip = await Trip.findOne({ where: { vehicleId: vehicle.id, status: "in_progress" } })

        if (vehicleTrip) {
            throw new HttpError(409, `El vehículo ${vehicle.code} ya tiene un viaje en curso.`)
        }

        this.assertRouteAvailable(route)

        if (isInaccurate(location.accuracy)) {
            throw new HttpError(422, "La ubicación del teléfono es demasiado imprecisa para iniciar el viaje. Espera a tener mejor señal GPS.")
        }

        const routeStops = await tripsService.findRouteStops(route.id)

        try {
            await Trip.create({
                routeId: route.id,
                vehicleId: vehicle.id,
                driverId,
                shiftTripId: plannedTrip.id,
                status: "in_progress",
                startedAt: now,
                lastLatitude: location.latitude,
                lastLongitude: location.longitude,
                lastAccuracy: location.accuracy ?? null,
                lastPositionAt: normalizeRecordedAt(location.recordedAt, now),
                lastStopPosition: positionFromLocation(location.latitude, location.longitude, routeStops)
            })
        } catch (error) {
            // Dos solicitudes simultáneas para el mismo viaje planificado: solo una lo inicia.
            if (error instanceof UniqueConstraintError) {
                throw new HttpError(409, "Este viaje ya está en curso.")
            }

            throw error
        }

        return this.getCurrentTrip(driverId)
    }

    // Registra una o varias ubicaciones (por ejemplo, las acumuladas durante un corte de conexión).
    // Se procesan en orden cronológico y se guarda la más reciente; todas cuentan para el avance.
    async recordLocations(driverId, tripId, locations) {
        const trip = await this.findDriverTrip(driverId, tripId)

        if (trip.status !== "in_progress") {
            throw new HttpError(409, "El viaje ya finalizó. Ya no es necesario enviar la ubicación.")
        }

        const now = new Date()
        const routeStops = await tripsService.findRouteStops(trip.routeId)
        const minIntervalMs = operationConfig.locationMinIntervalSeconds * 1000
        const points = locations
            .map((location, index) => ({
                ...location,
                index,
                recordedAt: normalizeRecordedAt(location.recordedAt, now)
            }))
            .sort((a, b) => a.recordedAt - b.recordedAt || a.index - b.index)

        let lastRecordedAt = trip.lastPositionAt ? new Date(trip.lastPositionAt) : null
        // Se parte del avance ya conocido (guardado o calculado con la última ubicación), para que no retroceda.
        let stopPosition = getPassedPosition(trip, routeStops)
        let latest = null
        const ignored = []

        for (const point of points) {
            let reason = null

            if (isInaccurate(point.accuracy)) {
                reason = "inaccurate"
            } else if (lastRecordedAt && point.recordedAt <= lastRecordedAt) {
                reason = "outdated"
            } else if (lastRecordedAt && point.recordedAt - lastRecordedAt < minIntervalMs) {
                reason = "too_frequent"
            }

            if (reason) {
                ignored.push({
                    index: point.index,
                    recordedAt: point.recordedAt,
                    reason,
                    reasonLabel: locationIgnoredLabels[reason]
                })
                continue
            }

            stopPosition = Math.max(stopPosition, positionFromLocation(point.latitude, point.longitude, routeStops))
            lastRecordedAt = point.recordedAt
            latest = point
        }

        if (latest) {
            await trip.update({
                lastLatitude: latest.latitude,
                lastLongitude: latest.longitude,
                lastAccuracy: latest.accuracy ?? null,
                lastPositionAt: latest.recordedAt,
                lastStopPosition: stopPosition
            })

            await this.refreshOpenRequests(trip, routeStops)
        }

        return {
            accepted: points.length - ignored.length,
            ignored: ignored.sort((a, b) => a.index - b.index),
            location: this.formatLocation(trip, now),
            progress: this.formatProgress(trip, routeStops)
        }
    }

    // Finaliza el viaje: registra la hora de término, deja de aceptar ubicaciones y cierra las
    // vinculaciones de los pasajeros y sus solicitudes pendientes con el motivo "trip_ended" (VIA-03).
    async finishTrip(driverId, tripId) {
        const trip = await this.findDriverTrip(driverId, tripId)

        if (trip.status !== "in_progress") {
            throw new HttpError(409, "Este viaje ya estaba finalizado.")
        }

        const endedAt = new Date()

        const closed = await db.transaction(async (transaction) => {
            await trip.update({ status: "finished", endedAt }, { transaction })

            const links = await TripLink.findAll({
                where: { tripId: trip.id, endedAt: null },
                attributes: ["id"],
                transaction
            })
            const linkIds = links.map((link) => link.id)

            if (!linkIds.length) return { links: 0, requests: 0 }

            await TripLink.update(
                { endedAt, endReason: "trip_ended" },
                { where: { id: linkIds }, transaction }
            )

            const [requests] = await StopRequest.update(
                { status: "closed", closeReason: "trip_ended", closedAt: endedAt },
                { where: { tripLinkId: linkIds, status: { [Op.ne]: "closed" } }, transaction }
            )

            return { links: linkIds.length, requests }
        })

        const routeStops = await tripsService.findRouteStops(trip.routeId)

        return {
            trip: this.formatTrip(trip, routeStops),
            closedLinks: closed.links,
            closedRequests: closed.requests
        }
    }

    async findInProgressTrip(driverId) {
        return Trip.findOne({
            where: { driverId, status: "in_progress" },
            include: [routeInclude, vehicleInclude, { model: ShiftTrip, as: "shiftTrip" }],
            order: [["startedAt", "DESC"], ["id", "DESC"]]
        })
    }

    // Un viaje de otro conductor responde igual que uno inexistente.
    async findDriverTrip(driverId, tripId) {
        const trip = await Trip.findOne({
            where: { id: tripId, driverId },
            include: [routeInclude, vehicleInclude, { model: ShiftTrip, as: "shiftTrip" }]
        })

        if (!trip) {
            throw new HttpError(404, "No encontramos ese viaje entre los tuyos.")
        }

        return trip
    }

    async findCurrentShift(driverId) {
        const currentTrip = await this.findInProgressTrip(driverId)
        let shiftId = currentTrip?.shiftTrip?.shiftId ?? null

        if (!shiftId) {
            const startedShift = await Shift.findOne({
                where: { driverId, status: "in_progress" },
                order: [["actualStartAt", "DESC"], ["id", "DESC"]]
            })

            shiftId = startedShift?.id ?? null
        }

        if (!shiftId) {
            const shift = await Shift.findOne({
                where: {
                    driverId,
                    status: { [Op.ne]: "finished" },
                    plannedEndAt: { [Op.gte]: addMinutes(new Date(), -operationConfig.shiftTripWindowMinutes) }
                },
                order: [["plannedStartAt", "ASC"], ["id", "ASC"]]
            })

            shiftId = shift?.id ?? null
        }

        return shiftId ? this.loadShift({ id: shiftId }) : null
    }

    // Turno con su vehículo y sus viajes planificados (cada uno con su recorrido y su viaje real).
    async loadShift(where) {
        return Shift.findOne({
            where,
            include: [
                vehicleInclude,
                {
                    model: ShiftTrip,
                    as: "plannedTrips",
                    include: [routeInclude, { model: Trip, as: "trip" }]
                }
            ],
            order: [[{ model: ShiftTrip, as: "plannedTrips" }, "position", "ASC"]]
        })
    }

    // Actualiza el estado de las solicitudes pendientes del viaje con la misma regla del seguimiento
    // del pasajero, sin esperar a que este consulte: superado el paradero se cierran y el siguiente pasa a "Próxima".
    async refreshOpenRequests(trip, routeStops) {
        const requests = await StopRequest.findAll({
            where: { status: { [Op.ne]: "closed" } },
            include: [{
                model: TripLink,
                as: "tripLink",
                required: true,
                where: { tripId: trip.id, endedAt: null }
            }]
        })

        for (const request of requests) {
            await tripsService.refreshRequest(request, trip, routeStops)
        }
    }

    // ADM-01: un recorrido o línea desactivados no se usan en viajes nuevos. Una línea suspendida
    // tampoco opera mientras dure la suspensión.
    assertRouteAvailable(route) {
        const { line } = route

        if (route.status !== "active" || line.status === "inactive") {
            throw new HttpError(409, `El recorrido ${route.name} de la línea ${line.code} está desactivado.`)
        }

        if (line.status === "suspended") {
            throw new HttpError(409, `La línea ${line.code} tiene su servicio suspendido temporalmente.`)
        }
    }

    tripWindow(shift) {
        return {
            from: addMinutes(shift.plannedStartAt, -operationConfig.shiftTripWindowMinutes),
            until: addMinutes(shift.plannedEndAt, operationConfig.shiftTripWindowMinutes)
        }
    }

    // Incluye el cumplimiento del turno (VEH-03): por eso recibe el margen de tolerancia vigente.
    formatShift(shift, toleranceMinutes) {
        const window = this.tripWindow(shift)
        const compliance = buildShiftCompliance(shift, shift.plannedTrips, toleranceMinutes)
        const plannedTrips = shift.plannedTrips.map((plannedTrip) =>
            this.formatPlannedTrip(plannedTrip, compliance.trips.get(plannedTrip.id))
        )

        return {
            id: shift.id,
            status: shift.status,
            statusLabel: shiftStatusLabels[shift.status] ?? shift.status,
            plannedStartAt: shift.plannedStartAt,
            plannedEndAt: shift.plannedEndAt,
            actualStartAt: shift.actualStartAt ?? null,
            actualEndAt: shift.actualEndAt ?? null,
            tripsAvailableFrom: window.from,
            tripsAvailableUntil: window.until,
            vehicle: this.formatVehicle(shift.vehicle),
            vehicleReception: this.formatVehicleReport(shift.startVehicleStatus, shift.startVehicleNotes),
            vehicleDelivery: this.formatVehicleReport(shift.endVehicleStatus, shift.endVehicleNotes),
            compliance: {
                toleranceMinutes: compliance.toleranceMinutes,
                start: compliance.start,
                end: compliance.end,
                ...compliance.summary
            },
            plannedTrips,
            nextPlannedTripId: plannedTrips.find((plannedTrip) => plannedTrip.status === "pending")?.id ?? null
        }
    }

    formatVehicleReport(status, notes) {
        if (!status) return null

        return {
            status,
            statusLabel: vehicleStatusLabels[status] ?? status,
            notes: notes ?? null
        }
    }

    formatPlannedTrip(plannedTrip, compliance = null) {
        const { trip } = plannedTrip
        let status = "pending"

        if (trip) status = trip.status === "in_progress" ? "in_progress" : "finished"

        return {
            id: plannedTrip.id,
            position: plannedTrip.position,
            compliance,
            plannedStartAt: plannedTrip.plannedStartAt,
            plannedEndAt: plannedTrip.plannedEndAt,
            status,
            statusLabel: plannedTripStatusLabels[status],
            line: formatLine(plannedTrip.route.line),
            route: formatRoute(plannedTrip.route),
            trip: trip
                ? { id: trip.id, startedAt: trip.startedAt, endedAt: trip.endedAt }
                : null
        }
    }

    formatTrip(trip, routeStops) {
        const passedPosition = getPassedPosition(trip, routeStops)
        const { shiftTrip } = trip

        return {
            id: trip.id,
            status: trip.status,
            statusLabel: tripStatusLabels[trip.status] ?? trip.status,
            startedAt: trip.startedAt,
            endedAt: trip.endedAt,
            vehicle: this.formatVehicle(trip.vehicle),
            line: formatLine(trip.route.line),
            route: formatRoute(trip.route),
            plannedTrip: shiftTrip
                ? {
                    id: shiftTrip.id,
                    shiftId: shiftTrip.shiftId,
                    position: shiftTrip.position,
                    plannedStartAt: shiftTrip.plannedStartAt,
                    plannedEndAt: shiftTrip.plannedEndAt
                }
                : null,
            location: this.formatLocation(trip),
            progress: this.formatProgress(trip, routeStops),
            stops: this.activeStops(routeStops).map((routeStop) => ({
                ...this.formatRouteStop(routeStop),
                passed: routeStop.position <= passedPosition
            }))
        }
    }

    // Si el viaje sigue en curso y no llegan ubicaciones, se informa la última como atrasada
    // conservando su hora (VEH-01, RNF-12).
    formatLocation(trip, now = new Date()) {
        if (trip.lastLatitude == null || trip.lastLongitude == null) return null

        const updatedAt = trip.lastPositionAt ? new Date(trip.lastPositionAt) : null
        const secondsSinceUpdate = updatedAt ? Math.max(0, Math.round((now - updatedAt) / 1000)) : null
        const isStale = trip.status === "in_progress" &&
            (secondsSinceUpdate == null || secondsSinceUpdate > operationConfig.locationStaleSeconds)

        return {
            latitude: trip.lastLatitude,
            longitude: trip.lastLongitude,
            accuracy: trip.lastAccuracy ?? null,
            updatedAt,
            secondsSinceUpdate,
            isStale,
            notice: isStale ? staleLocationNotice : null
        }
    }

    formatProgress(trip, routeStops) {
        const passedPosition = getPassedPosition(trip, routeStops)
        const activeStops = this.activeStops(routeStops)
        const remaining = activeStops.filter((routeStop) => routeStop.position > passedPosition)

        return {
            lastStopPosition: passedPosition,
            totalStops: activeStops.length,
            passedStops: activeStops.length - remaining.length,
            remainingStops: remaining.length,
            nextStop: remaining.length ? this.formatRouteStop(remaining[0]) : null
        }
    }

    // Los paraderos desactivados siguen en el recorrido, pero el vehículo no se detiene en ellos.
    activeStops(routeStops) {
        return routeStops.filter((routeStop) => routeStop.stop.status === "active")
    }

    formatRouteStop(routeStop) {
        return {
            position: routeStop.position,
            ...formatStopSummary(routeStop.stop),
            latitude: routeStop.stop.latitude,
            longitude: routeStop.stop.longitude
        }
    }

    formatVehicle(vehicle) {
        return {
            id: vehicle.id,
            code: vehicle.code,
            plate: vehicle.plate,
            status: vehicle.status,
            statusLabel: vehicleStatusLabels[vehicle.status] ?? vehicle.status
        }
    }
}

module.exports = new DriverTripsService()
