const { Op } = require("sequelize")
const { TripLink, Trip, Route, Line, StopRequest, Stop, Incident, FavoriteLine } = require("../models")
const notificationsService = require("./notifications.services")

const HOUR_MS = 3600000
const RECENT_LINK_HOURS = 12
const LINE_SUSPENDED_PREFIX = "line-suspended:"

class PassengerNotificationsService {
    async sync({ userId, guestToken }) {
        const recipientKey = userId
            ? notificationsService.userRecipient(userId)
            : notificationsService.guestRecipient(guestToken)

        await this.syncTrips(recipientKey, { userId, guestToken })

        if (userId) await this.syncFavoriteLines(recipientKey, userId)

        return recipientKey
    }

    async syncTrips(recipientKey, { userId, guestToken }) {
        const now = new Date()
        const links = await TripLink.findAll({
            where: {
                ...(userId ? { userId } : { userId: null, guestToken }),
                [Op.or]: [
                    { endedAt: null },
                    { endedAt: { [Op.gte]: new Date(now - RECENT_LINK_HOURS * HOUR_MS) } }
                ]
            },
            include: [
                {
                    model: Trip,
                    as: "trip",
                    required: true,
                    include: [{ model: Route, as: "route", required: true, include: [{ model: Line, as: "line", required: true }] }]
                },
                {
                    model: StopRequest,
                    as: "stopRequests",
                    include: [{ model: Stop, as: "stop", required: true }]
                }
            ]
        })

        for (const link of links) {
            const { trip } = link
            const { route } = trip
            const tripReference = { tripId: trip.id, lineId: route.line.id, routeId: route.id }

            for (const request of link.stopRequests) {
                if (!link.endedAt && request.status === "next") {
                    await notificationsService.notify({
                        recipientKey,
                        audience: "passenger",
                        type: "destination_next",
                        title: "Tu paradero es el siguiente",
                        message: `El próximo paradero es ${request.stop.name}. Prepárate para bajar.`,
                        reference: { ...tripReference, stopId: request.stopId },
                        dedupeKey: `destination-next:${request.id}`
                    })
                }

                if (request.status === "closed" && request.closeReason === "trip_ended") {
                    await notificationsService.notify({
                        recipientKey,
                        audience: "passenger",
                        type: "trip_ended_early",
                        title: "El viaje finalizó antes de tu destino",
                        message: `El viaje de la línea ${route.line.code} finalizó antes de llegar a ${request.stop.name}.`,
                        reference: { ...tripReference, stopId: request.stopId },
                        dedupeKey: `trip-ended:${request.id}`
                    })
                }
            }

            const incidents = await Incident.findAll({
                where: {
                    tripId: trip.id,
                    reportedAt: { [Op.gte]: link.linkedAt, [Op.lte]: link.endedAt ?? now },
                    [Op.or]: [{ category: "route" }, { vehicleStatus: "out_of_service" }]
                },
                order: [["reportedAt", "ASC"], ["id", "ASC"]]
            })

            for (const incident of incidents) {
                await notificationsService.notify({
                    recipientKey,
                    audience: "passenger",
                    type: "route_incident",
                    title: "Incidencia en tu recorrido",
                    message: `Se informó una incidencia en el recorrido ${route.name} de la línea ${route.line.code}: ${incident.description}`,
                    reference: { ...tripReference, incidentId: incident.id },
                    dedupeKey: `incident:${incident.id}`
                })
            }
        }
    }

    async syncFavoriteLines(recipientKey, userId) {
        const favorites = await FavoriteLine.findAll({
            where: { userId },
            include: [{ model: Line, as: "line", required: true, where: { status: "suspended" } }]
        })
        const activeKeys = []

        for (const { line } of favorites) {
            const dedupeKey = `${LINE_SUSPENDED_PREFIX}${line.id}`
            activeKeys.push(dedupeKey)

            await notificationsService.notify({
                recipientKey,
                audience: "passenger",
                type: "favorite_line_suspended",
                title: "Línea favorita suspendida",
                message: `La línea ${line.code} ${line.name} tiene su servicio suspendido temporalmente.`,
                reference: { lineId: line.id },
                dedupeKey,
                ongoing: true
            })
        }

        await notificationsService.endOngoing(recipientKey, LINE_SUSPENDED_PREFIX, activeKeys)
    }
}

module.exports = new PassengerNotificationsService()
