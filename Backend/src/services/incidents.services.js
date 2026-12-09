const db = require("../config/database")
const { Incident, Shift, ShiftTrip, Trip, Route, Line, Vehicle } = require("../models")
const HttpError = require("../utils/HttpError")
const vehicleStatusService = require("./vehicleStatus.services")
const { formatLine, formatRoute } = require("../utils/networkFormat")
const { paginationOffset, buildPagination } = require("../utils/pagination")
const { incidentCategoryLabels, incidentStatusLabels, vehicleStatusLabels } = require("../config/operation")

// Incidencias del vehículo o del recorrido informadas por el conductor durante su turno (VEH-03).
// Quedan disponibles para el administrador (ADM-02, ADM-04).

const incidentInclude = [
    { model: Vehicle, as: "vehicle", required: true },
    {
        model: Trip,
        as: "trip",
        include: [{ model: Route, as: "route", include: [{ model: Line, as: "line" }] }]
    }
]

class IncidentsService {
    // Si el conductor informa un estado del vehículo, este se actualiza y queda en la bitácora
    // asociado a la incidencia.
    async reportIncident(driverId, { category, description, vehicleStatus }) {
        const shift = await Shift.findOne({
            where: { driverId, status: "in_progress" },
            include: [{ model: Vehicle, as: "vehicle", required: true }],
            order: [["actualStartAt", "DESC"], ["id", "DESC"]]
        })

        if (!shift) {
            throw new HttpError(409, "Solo puedes registrar incidencias durante un turno en curso.")
        }

        const currentTrip = await Trip.findOne({
            where: { driverId, status: "in_progress" },
            include: [{ model: ShiftTrip, as: "shiftTrip", required: true, where: { shiftId: shift.id } }]
        })

        const incident = await db.transaction(async (transaction) => {
            const created = await Incident.create({
                shiftId: shift.id,
                tripId: currentTrip?.id ?? null,
                vehicleId: shift.vehicleId,
                driverId,
                category,
                description,
                vehicleStatus: vehicleStatus ?? null
            }, { transaction })

            if (vehicleStatus) {
                await vehicleStatusService.record(shift.vehicle, {
                    status: vehicleStatus,
                    notes: description,
                    source: "incident",
                    reportedById: driverId,
                    shiftId: shift.id,
                    incidentId: created.id
                }, transaction)
            }

            return created
        })

        return Incident.findByPk(incident.id, { include: incidentInclude })
    }

    async listIncidents(driverId, { page, limit }) {
        const { rows, count } = await Incident.findAndCountAll({
            where: { driverId },
            include: incidentInclude,
            order: [["reportedAt", "DESC"], ["id", "DESC"]],
            limit,
            offset: paginationOffset({ page, limit }),
            distinct: true
        })

        return {
            items: rows.map((incident) => this.formatIncident(incident)),
            pagination: buildPagination({ page, limit }, count)
        }
    }

    async findShiftIncidents(shiftId) {
        return Incident.findAll({
            where: { shiftId },
            include: incidentInclude,
            order: [["reportedAt", "ASC"], ["id", "ASC"]]
        })
    }

    formatIncident(incident) {
        const { trip, vehicle } = incident

        return {
            id: incident.id,
            category: incident.category,
            categoryLabel: incidentCategoryLabels[incident.category] ?? incident.category,
            description: incident.description,
            vehicleStatus: incident.vehicleStatus,
            vehicleStatusLabel: incident.vehicleStatus
                ? vehicleStatusLabels[incident.vehicleStatus] ?? incident.vehicleStatus
                : null,
            status: incident.status,
            statusLabel: incidentStatusLabels[incident.status] ?? incident.status,
            reportedAt: incident.reportedAt,
            resolvedAt: incident.resolvedAt,
            shiftId: incident.shiftId,
            vehicle: {
                id: vehicle.id,
                code: vehicle.code,
                plate: vehicle.plate
            },
            trip: trip
                ? {
                    id: trip.id,
                    line: trip.route?.line ? formatLine(trip.route.line) : null,
                    route: trip.route ? formatRoute(trip.route) : null
                }
                : null
        }
    }
}

module.exports = new IncidentsService()
