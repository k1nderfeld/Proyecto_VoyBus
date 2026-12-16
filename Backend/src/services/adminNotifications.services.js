const { Op } = require("sequelize")
const { Shift, Trip, Route, Line, Vehicle, User, Incident, VehicleStatusLog } = require("../models")
const notificationsService = require("./notifications.services")
const driverTripsService = require("./driverTrips.services")
const operationSettingsService = require("./operationSettings.services")
const { incidentCategoryLabels } = require("../config/operation")
const { formatTime, formatDate } = require("../utils/dateFormat")

const MINUTE_MS = 60000
const HOUR_MS = 3600000
const MISSED_SHIFT_HOURS = 24
const NEW_INCIDENT_HOURS = 48
const STALE_TRIP_COOLDOWN_MINUTES = 10
const SHIFT_NOT_STARTED_PREFIX = "shift-not-started:"
const VEHICLE_OUT_PREFIX = "vehicle-out-of-service:"
const TRIP_STALE_PREFIX = "trip-location-stale:"

const driverInclude = { model: User, as: "driver", attributes: ["id", "name", "driverCode"], paranoid: false }

const driverReference = (driver) => (driver ? { id: driver.id, name: driver.name, driverCode: driver.driverCode } : null)

const vehicleReference = (vehicle) => ({ id: vehicle.id, code: vehicle.code, plate: vehicle.plate })

class AdminNotificationsService {
    async sync() {
        const recipientKey = notificationsService.adminRecipient()
        const now = new Date()

        await this.syncShiftsNotStarted(recipientKey, now)
        await this.syncNewIncidents(recipientKey, now)
        await this.syncVehiclesOutOfService(recipientKey)
        await this.syncStaleTrips(recipientKey, now)

        return recipientKey
    }

    async syncShiftsNotStarted(recipientKey, now) {
        const toleranceMinutes = await operationSettingsService.getDelayToleranceMinutes()
        const shifts = await Shift.findAll({
            where: {
                status: "planned",
                plannedStartAt: {
                    [Op.lt]: new Date(now - toleranceMinutes * MINUTE_MS),
                    [Op.gte]: new Date(now - MISSED_SHIFT_HOURS * HOUR_MS)
                }
            },
            include: [{ model: Vehicle, as: "vehicle", required: true }, driverInclude]
        })
        const activeKeys = []

        for (const shift of shifts) {
            const dedupeKey = `${SHIFT_NOT_STARTED_PREFIX}${shift.id}`
            activeKeys.push(dedupeKey)

            await notificationsService.notify({
                recipientKey,
                audience: "admin",
                type: "shift_not_started",
                title: "Turno sin iniciar",
                message: `${shift.driver?.name ?? "El conductor"} no ha iniciado el turno de las ${formatTime(shift.plannedStartAt)} del ${formatDate(shift.plannedStartAt)} con el vehículo ${shift.vehicle.code}. Se superó el margen de ${toleranceMinutes} minutos.`,
                reference: {
                    shiftId: shift.id,
                    driver: driverReference(shift.driver),
                    vehicle: vehicleReference(shift.vehicle),
                    plannedStartAt: shift.plannedStartAt
                },
                dedupeKey,
                ongoing: true
            })
        }

        await notificationsService.endOngoing(recipientKey, SHIFT_NOT_STARTED_PREFIX, activeKeys)
    }

    async syncNewIncidents(recipientKey, now) {
        const incidents = await Incident.findAll({
            where: { reportedAt: { [Op.gte]: new Date(now - NEW_INCIDENT_HOURS * HOUR_MS) } },
            include: [{ model: Vehicle, as: "vehicle", required: true }, driverInclude],
            order: [["reportedAt", "ASC"], ["id", "ASC"]]
        })

        for (const incident of incidents) {
            const categoryLabel = (incidentCategoryLabels[incident.category] ?? incident.category).toLowerCase()

            await notificationsService.notify({
                recipientKey,
                audience: "admin",
                type: "new_incident",
                title: "Nueva incidencia informada",
                message: `${incident.driver?.name ?? "Un conductor"} informó una incidencia del ${categoryLabel} durante su turno con ${incident.vehicle.code}: ${incident.description}`,
                reference: {
                    incidentId: incident.id,
                    shiftId: incident.shiftId,
                    tripId: incident.tripId,
                    driver: driverReference(incident.driver),
                    vehicle: vehicleReference(incident.vehicle),
                    reportedAt: incident.reportedAt
                },
                dedupeKey: `incident:${incident.id}`
            })
        }
    }

    async syncVehiclesOutOfService(recipientKey) {
        const vehicles = await Vehicle.findAll({ where: { status: "out_of_service", enabled: true } })
        const activeKeys = []

        for (const vehicle of vehicles) {
            const dedupeKey = `${VEHICLE_OUT_PREFIX}${vehicle.id}`
            activeKeys.push(dedupeKey)

            const log = await VehicleStatusLog.findOne({
                where: { vehicleId: vehicle.id, status: "out_of_service" },
                include: [{ model: User, as: "reportedBy", attributes: ["id", "name", "driverCode", "role"], paranoid: false }],
                order: [["createdAt", "DESC"], ["id", "DESC"]]
            })
            const reporter = log?.reportedBy ? ` por ${log.reportedBy.name}` : ""
            const reason = log?.notes ? ` Motivo: ${log.notes}` : ""

            await notificationsService.notify({
                recipientKey,
                audience: "admin",
                type: "vehicle_out_of_service",
                title: "Vehículo fuera de servicio",
                message: `El vehículo ${vehicle.code} fue reportado fuera de servicio${reporter}.${reason}`,
                reference: {
                    vehicle: vehicleReference(vehicle),
                    driver: log?.reportedBy?.role === "driver" ? driverReference(log.reportedBy) : null,
                    statusLogId: log?.id ?? null,
                    reportedAt: log?.createdAt ?? null
                },
                dedupeKey,
                ongoing: true
            })
        }

        await notificationsService.endOngoing(recipientKey, VEHICLE_OUT_PREFIX, activeKeys)
    }

    async syncStaleTrips(recipientKey, now) {
        const trips = await Trip.findAll({
            where: { status: "in_progress" },
            include: [
                { model: Route, as: "route", required: true, include: [{ model: Line, as: "line", required: true }] },
                { model: Vehicle, as: "vehicle", required: true },
                driverInclude
            ]
        })
        const activeKeys = []

        for (const trip of trips) {
            const location = driverTripsService.formatLocation(trip, now)

            if (location && !location.isStale) continue

            const dedupeKey = `${TRIP_STALE_PREFIX}${trip.id}`
            const since = location?.updatedAt ? ` desde las ${formatTime(location.updatedAt)}` : ""
            activeKeys.push(dedupeKey)

            await notificationsService.notify({
                recipientKey,
                audience: "admin",
                type: "trip_location_stale",
                title: "Viaje sin actualizar su ubicación",
                message: `El vehículo ${trip.vehicle.code} de la línea ${trip.route.line.code} no actualiza su ubicación${since}. Puede deberse a un problema de señal o de conexión.`,
                reference: {
                    tripId: trip.id,
                    driver: driverReference(trip.driver),
                    vehicle: vehicleReference(trip.vehicle),
                    lastUpdatedAt: location?.updatedAt ?? null
                },
                dedupeKey,
                ongoing: true,
                cooldownMinutes: STALE_TRIP_COOLDOWN_MINUTES
            })
        }

        await notificationsService.endOngoing(recipientKey, TRIP_STALE_PREFIX, activeKeys)
    }
}

module.exports = new AdminNotificationsService()
