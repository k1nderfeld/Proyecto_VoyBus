const { Op } = require("sequelize")
const { TripLink, Trip, Route, Line, StopRequest, Stop, Incident, FavoriteLine, UserPreference } = require("../models")
const notificationsService = require("./notifications.services")
const { preferenceDefinitions } = require("../config/preferences")

const HOUR_MS = 3600000
const RECENT_LINK_HOURS = 12
const LINE_SUSPENDED_PREFIX = "line-suspended:"

const TYPE_PREFERENCES = {
    destination_next: "notifyNextStop",
    trip_ended_early: "notifyTripEndedEarly",
    route_incident: "notifyRouteIncident",
    favorite_line_suspended: "notifyFavoriteLineSuspended"
}

class PassengerNotificationsService {
    async sync({ userId, guestToken }) {
        const recipientKey = userId
            ? notificationsService.userRecipient(userId)
            : notificationsService.guestRecipient(guestToken)

        const enabledTypes = await this.findEnabledTypes(userId)

        await this.syncTrips(recipientKey, { userId, guestToken }, enabledTypes)

        if (userId) await this.syncFavoriteLines(recipientKey, userId, enabledTypes)

        return recipientKey
    }

    async findEnabledTypes(userId) {
        const preference = userId ? await UserPreference.findOne({ where: { userId } }) : null
        const enabled = new Set()

        for (const [type, column] of Object.entries(TYPE_PREFERENCES)) {
            const definition = preferenceDefinitions.find((item) => item.column === column)
            const value = preference ? preference[column] : definition?.defaultValue ?? true

            if (value) enabled.add(type)
        }

        return enabled
    }

    async notifyIfEnabled(enabledTypes, payload) {
        if (!enabledTypes.has(payload.type)) return null

        return notificationsService.notify(payload)
    }

    async syncTrips(recipientKey, { userId, guestToken }, enabledTypes) {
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
                    await this.notifyIfEnabled(enabledTypes, {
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
                    await this.notifyIfEnabled(enabledTypes, {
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
                await this.notifyIfEnabled(enabledTypes, {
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

    async syncFavoriteLines(recipientKey, userId, enabledTypes) {
        if (!enabledTypes.has("favorite_line_suspended")) {
            await notificationsService.endOngoing(recipientKey, LINE_SUSPENDED_PREFIX)
            return
        }

        const favorites = await FavoriteLine.findAll({
            where: { userId },
            include: [{ model: Line, as: "line", required: true, where: { status: "suspended" } }]
        })
        const activeKeys = []

        for (const { line } of favorites) {
            const dedupeKey = `${LINE_SUSPENDED_PREFIX}${line.id}`
            activeKeys.push(dedupeKey)

            await this.notifyIfEnabled(enabledTypes, {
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
