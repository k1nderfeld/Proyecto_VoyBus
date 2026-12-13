const { Op } = require("sequelize")
const { Shift, ShiftTrip, Trip, Route, Line, Vehicle, Incident, VehicleStatusLog } = require("../models")
const notificationsService = require("./notifications.services")
const driverTripsService = require("./driverTrips.services")
const { directionLabels } = require("../config/network")
const { vehicleStatusLabels } = require("../config/operation")
const { formatTime, formatDate, formatTimeRange } = require("../utils/dateFormat")

const MINUTE_MS = 60000
const HOUR_MS = 3600000
const SHIFT_REMINDER_MINUTES = 30
const ROUTE_INCIDENT_HOURS = 3
const VEHICLE_STATUS_HOURS = 24
const GPS_COOLDOWN_MINUTES = 10
const GPS_STALE_PREFIX = "gps-stale:"

const shiftInclude = [
    { model: Vehicle, as: "vehicle", required: true },
    {
        model: ShiftTrip,
        as: "plannedTrips",
        include: [{ model: Route, as: "route", required: true, include: [{ model: Line, as: "line", required: true }] }]
    }
]

const routeLabel = (route) => `${route.line.code} ${directionLabels[route.direction] ?? route.direction}`

const tripsLabel = (plannedTrips) =>
    plannedTrips.map((plannedTrip) => `${formatTime(plannedTrip.plannedStartAt)} ${routeLabel(plannedTrip.route)}`).join(", ")

const sortTrips = (plannedTrips) => [...plannedTrips].sort((a, b) => a.position - b.position)

class DriverNotificationsService {
    async sync(driverId) {
        const recipientKey = notificationsService.userRecipient(driverId)
        const now = new Date()

        await this.syncShiftReminders(recipientKey, driverId, now)

        const trip = await Trip.findOne({
            where: { driverId, status: "in_progress" },
            include: [{ model: Route, as: "route", required: true, include: [{ model: Line, as: "line", required: true }] }]
        })

        await this.syncRouteIncidents(recipientKey, driverId, trip, now)
        await this.syncGpsStatus(recipientKey, trip, now)
        await this.syncVehicleStatus(recipientKey, driverId, now)

        return recipientKey
    }

    async syncShiftReminders(recipientKey, driverId, now) {
        const shifts = await Shift.findAll({
            where: {
                driverId,
                status: "planned",
                plannedStartAt: { [Op.gte]: now, [Op.lte]: new Date(now.getTime() + SHIFT_REMINDER_MINUTES * MINUTE_MS) }
            },
            include: [{ model: Vehicle, as: "vehicle", required: true }]
        })

        for (const shift of shifts) {
            await notificationsService.notify({
                recipientKey,
                audience: "driver",
                type: "shift_starting_soon",
                title: "Tu turno comienza pronto",
                message: `Tu turno comienza a las ${formatTime(shift.plannedStartAt)} con el vehículo ${shift.vehicle.code}.`,
                reference: { shiftId: shift.id, vehicleId: shift.vehicleId },
                dedupeKey: `shift-soon:${shift.id}`
            })
        }
    }

    async syncRouteIncidents(recipientKey, driverId, trip, now) {
        if (!trip) return

        const incidents = await Incident.findAll({
            where: {
                category: "route",
                driverId: { [Op.ne]: driverId },
                reportedAt: { [Op.gte]: new Date(now - ROUTE_INCIDENT_HOURS * HOUR_MS) }
            },
            include: [{ model: Trip, as: "trip", required: true, where: { routeId: trip.routeId } }],
            order: [["reportedAt", "ASC"], ["id", "ASC"]]
        })

        for (const incident of incidents) {
            await notificationsService.notify({
                recipientKey,
                audience: "driver",
                type: "route_incident",
                title: "Incidencia en tu recorrido",
                message: `Otro conductor informó una incidencia en el recorrido ${trip.route.name} de la línea ${trip.route.line.code}: ${incident.description}`,
                reference: { tripId: trip.id, routeId: trip.routeId, lineId: trip.route.line.id, incidentId: incident.id },
                dedupeKey: `route-incident:${incident.id}`
            })
        }
    }

    async syncGpsStatus(recipientKey, trip, now) {
        const location = trip ? driverTripsService.formatLocation(trip, now) : null

        if (!trip || (location && !location.isStale)) {
            await notificationsService.endOngoing(recipientKey, GPS_STALE_PREFIX)
            return
        }

        const dedupeKey = `${GPS_STALE_PREFIX}${trip.id}`
        const since = location?.updatedAt ? ` desde las ${formatTime(location.updatedAt)}` : ""

        await notificationsService.notify({
            recipientKey,
            audience: "driver",
            type: "gps_signal_lost",
            title: "Sin actualización de ubicación",
            message: `No hemos recibido tu ubicación${since}. Revisa el GPS y la conexión del teléfono.`,
            reference: { tripId: trip.id, lastUpdatedAt: location?.updatedAt ?? null },
            dedupeKey,
            ongoing: true,
            cooldownMinutes: GPS_COOLDOWN_MINUTES
        })

        await notificationsService.endOngoing(recipientKey, GPS_STALE_PREFIX, [dedupeKey])
    }

    async syncVehicleStatus(recipientKey, driverId, now) {
        const since = new Date(now - VEHICLE_STATUS_HOURS * HOUR_MS)
        const shifts = await Shift.findAll({
            where: {
                driverId,
                [Op.or]: [
                    { status: "in_progress" },
                    {
                        status: "planned",
                        plannedEndAt: { [Op.gte]: now },
                        plannedStartAt: { [Op.lte]: new Date(now.getTime() + VEHICLE_STATUS_HOURS * HOUR_MS) }
                    }
                ]
            },
            include: [{ model: Vehicle, as: "vehicle", required: true }]
        })

        for (const shift of shifts) {
            const logs = await VehicleStatusLog.findAll({
                where: {
                    vehicleId: shift.vehicleId,
                    createdAt: { [Op.gte]: shift.createdAt > since ? shift.createdAt : since },
                    [Op.or]: [{ reportedById: null }, { reportedById: { [Op.ne]: driverId } }]
                },
                order: [["createdAt", "ASC"], ["id", "ASC"]]
            })

            for (const log of logs.filter((item) => item.previousStatus !== item.status)) {
                const statusLabel = (vehicleStatusLabels[log.status] ?? log.status).toLowerCase()
                const reason = log.notes ? ` Motivo: ${log.notes}` : ""

                await notificationsService.notify({
                    recipientKey,
                    audience: "driver",
                    type: "vehicle_status_changed",
                    title: "Cambió el estado de tu vehículo",
                    message: `El vehículo ${shift.vehicle.code} quedó ${statusLabel}.${reason}`,
                    reference: { shiftId: shift.id, vehicleId: shift.vehicleId, status: log.status },
                    dedupeKey: `vehicle-status:${log.id}`
                })
            }
        }
    }

    async snapshotShift(shiftId) {
        const shift = await Shift.findByPk(shiftId, { include: shiftInclude })

        if (!shift) return null

        return {
            id: shift.id,
            driverId: shift.driverId,
            vehicleId: shift.vehicleId,
            vehicleCode: shift.vehicle.code,
            plannedStartAt: new Date(shift.plannedStartAt),
            plannedEndAt: new Date(shift.plannedEndAt),
            plannedTrips: sortTrips(shift.plannedTrips)
        }
    }

    async notifyShiftAssigned(shiftId) {
        const shift = await this.snapshotShift(shiftId)

        if (!shift) return

        await notificationsService.notify({
            recipientKey: notificationsService.userRecipient(shift.driverId),
            audience: "driver",
            type: "shift_assigned",
            title: "Nuevo turno asignado",
            message: `Tienes un turno el ${formatDate(shift.plannedStartAt)} de ${formatTimeRange(shift.plannedStartAt, shift.plannedEndAt)} con el vehículo ${shift.vehicleCode}. Viajes: ${tripsLabel(shift.plannedTrips)}.`,
            reference: { shiftId: shift.id, vehicleId: shift.vehicleId },
            dedupeKey: `shift-assigned:${shift.id}:${Date.now()}`
        })
    }

    async notifyShiftUpdated(before) {
        const after = await this.snapshotShift(before.id)

        if (!after) return

        if (before.driverId !== after.driverId) {
            await this.notifyShiftRemoved(before, "reassigned")
            await this.notifyShiftAssigned(after.id)
            return
        }

        const changes = []

        if (before.plannedStartAt.getTime() !== after.plannedStartAt.getTime() ||
            before.plannedEndAt.getTime() !== after.plannedEndAt.getTime()) {
            changes.push({
                field: "schedule",
                label: "Horario",
                before: formatTimeRange(before.plannedStartAt, before.plannedEndAt),
                after: formatTimeRange(after.plannedStartAt, after.plannedEndAt)
            })
        }

        if (before.vehicleId !== after.vehicleId) {
            changes.push({ field: "vehicle", label: "Vehículo", before: before.vehicleCode, after: after.vehicleCode })
        }

        const beforeTrips = tripsLabel(before.plannedTrips)
        const afterTrips = tripsLabel(after.plannedTrips)

        if (beforeTrips !== afterTrips) {
            changes.push({ field: "trips", label: "Recorridos y viajes", before: beforeTrips, after: afterTrips })
        }

        if (!changes.length) return

        const detail = changes.map((change) => `${change.label.toLowerCase()} (${change.before} → ${change.after})`).join("; ")

        await notificationsService.notify({
            recipientKey: notificationsService.userRecipient(after.driverId),
            audience: "driver",
            type: "shift_updated",
            title: "Se modificó tu turno",
            message: `Cambios en tu turno del ${formatDate(after.plannedStartAt)}: ${detail}.`,
            reference: { shiftId: after.id, vehicleId: after.vehicleId, changes },
            dedupeKey: `shift-updated:${after.id}:${Date.now()}`
        })
    }

    async notifyShiftRemoved(before, reason = "deleted") {
        await notificationsService.notify({
            recipientKey: notificationsService.userRecipient(before.driverId),
            audience: "driver",
            type: "shift_removed",
            title: reason === "reassigned" ? "Turno reasignado" : "Turno eliminado",
            message: `Ya no tienes asignado el turno del ${formatDate(before.plannedStartAt)} de ${formatTimeRange(before.plannedStartAt, before.plannedEndAt)} con el vehículo ${before.vehicleCode}.`,
            reference: { shiftId: before.id, vehicleId: before.vehicleId },
            dedupeKey: `shift-removed:${before.id}:${Date.now()}`
        })
    }
}

module.exports = new DriverNotificationsService()
