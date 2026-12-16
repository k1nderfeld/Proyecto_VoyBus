const { Op } = require("sequelize")
const { Trip, Route, Line, Vehicle } = require("../models")
const { formatLine, formatRoute } = require("../utils/networkFormat")
const { visibleLineWhere } = require("../utils/networkQueries")

class VehiclesService {
    async listVehicles({ lineId }) {
        const routeWhere = { status: "active" }

        if (lineId) routeWhere.lineId = lineId

        const trips = await Trip.findAll({
            where: {
                status: "in_progress",
                lastLatitude: { [Op.ne]: null },
                lastLongitude: { [Op.ne]: null },
                lastPositionAt: { [Op.ne]: null }
            },
            include: [
                {
                    model: Route,
                    as: "route",
                    required: true,
                    where: routeWhere,
                    include: [{ model: Line, as: "line", required: true, where: visibleLineWhere }]
                },
                {
                    model: Vehicle,
                    as: "vehicle",
                    required: true
                }
            ],
            order: [["lastPositionAt", "DESC"], ["id", "ASC"]]
        })

        const items = trips.map((trip) => ({
            id: trip.id,
            vehicle: {
                id: trip.vehicle.id,
                code: trip.vehicle.code,
                plate: trip.vehicle.plate
            },
            line: formatLine(trip.route.line),
            route: formatRoute(trip.route),
            lastLocation: {
                latitude: trip.lastLatitude,
                longitude: trip.lastLongitude
            },
            lastPositionAt: trip.lastPositionAt,
            startedAt: trip.startedAt
        }))

        return {
            items,
            total: items.length,
            updatedAt: new Date().toISOString()
        }
    }
}

module.exports = new VehiclesService()
