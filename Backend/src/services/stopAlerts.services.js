const { Op } = require("sequelize")
const { StopRequest, TripLink } = require("../models")
const tripsService = require("./trips.services")
const driverTripsService = require("./driverTrips.services")
const { formatStopSummary } = require("../utils/networkFormat")
const { getPassedPosition } = require("../utils/tripProgress")
const { operationConfig } = require("../config/operation")

// Recepción de alertas de parada del conductor (VEH-02).
//
// La app consulta periódicamente y envía el "cursor" de la respuesta anterior: el identificador de la
// última solicitud que ya conoce. Como los identificadores son crecientes, una solicitud con un id mayor
// es nueva para el conductor. Así, al recuperar la conexión se informan solo las solicitudes que llegaron
// durante el corte, sin repetir las alertas ya recibidas. Sin cursor (por ejemplo, al abrir la app) se
// entrega la lista de paradas pendientes sin marcar nada como nuevo.

const requestCountLabel = (count) => (count === 1 ? "1 solicitud" : `${count} solicitudes`)

class StopAlertsService {
    async getStopAlerts(driverId, { after }) {
        const trip = await driverTripsService.findInProgressTrip(driverId)

        if (!trip) return null

        const routeStops = await tripsService.findRouteStops(trip.routeId)
        const passedPosition = getPassedPosition(trip, routeStops)
        const routeStopsById = new Map(routeStops.map((routeStop) => [routeStop.stopId, routeStop]))
        const nextStop = routeStops.find((routeStop) =>
            routeStop.position > passedPosition && routeStop.stop.status === "active"
        )

        const requests = await StopRequest.findAll({
            where: { status: { [Op.ne]: "closed" } },
            attributes: ["id", "stopId", "requestedAt"],
            include: [{
                model: TripLink,
                as: "tripLink",
                required: true,
                attributes: [],
                where: { tripId: trip.id, endedAt: null }
            }],
            order: [["id", "ASC"]]
        })

        // Las solicitudes de un mismo paradero se agrupan en una sola alerta con su contador (VIA-02).
        // Los paraderos ya superados no se muestran, aunque su solicitud todavía no se haya cerrado.
        const groups = new Map()

        for (const request of requests) {
            const routeStop = routeStopsById.get(request.stopId)

            if (!routeStop || routeStop.position <= passedPosition) continue

            if (!groups.has(routeStop.stopId)) {
                groups.set(routeStop.stopId, { routeStop, requests: [] })
            }

            groups.get(routeStop.stopId).requests.push(request)
        }

        const hasCursor = after != null
        const pending = [...groups.values()]
            .sort((a, b) => a.routeStop.position - b.routeStop.position)
            .map(({ routeStop, requests: stopRequests }) => {
                const newRequests = hasCursor
                    ? stopRequests.filter((request) => request.id > after).length
                    : 0

                return {
                    position: routeStop.position,
                    stop: {
                        ...formatStopSummary(routeStop.stop),
                        latitude: routeStop.stop.latitude,
                        longitude: routeStop.stop.longitude
                    },
                    isNext: Boolean(nextStop) && nextStop.position === routeStop.position,
                    requestCount: stopRequests.length,
                    requestCountLabel: requestCountLabel(stopRequests.length),
                    newRequests,
                    firstRequestedAt: stopRequests[0].requestedAt,
                    lastRequestedAt: stopRequests[stopRequests.length - 1].requestedAt
                }
            })

        const newAlerts = pending.filter((group) => group.newRequests > 0)
        const latestRequestId = requests.length ? requests[requests.length - 1].id : 0

        return {
            tripId: trip.id,
            pending,
            totalRequests: pending.reduce((total, group) => total + group.requestCount, 0),
            newAlerts: newAlerts.map((group) => ({
                position: group.position,
                stop: group.stop,
                requestCount: group.requestCount,
                newRequests: group.newRequests
            })),
            hasNewAlerts: newAlerts.length > 0,
            // El cursor nunca retrocede: si la última solicitud se cierra, se conserva el recibido.
            cursor: Math.max(after ?? 0, latestRequestId),
            nextStop: nextStop
                ? { position: nextStop.position, ...formatStopSummary(nextStop.stop) }
                : null,
            pollAfterSeconds: operationConfig.stopAlertsPollSeconds,
            checkedAt: new Date()
        }
    }
}

module.exports = new StopAlertsService()
