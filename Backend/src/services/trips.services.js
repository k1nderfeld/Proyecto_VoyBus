const crypto = require("crypto")
const { Op } = require("sequelize")
const { TripLink, Trip, Route, Line, Vehicle, StopRequest, RouteStop, Stop } = require("../models")
const HttpError = require("../utils/HttpError")
const { formatLine, formatRoute, formatStopSummary } = require("../utils/networkFormat")
const { visibleLineWhere } = require("../utils/networkQueries")

const methodLabels = {
    qr: "Código QR",
    manual: "Vinculación manual"
}

const stopRequestStatusLabels = {
    sent: "Enviada",
    next: "Próxima",
    closed: "Cerrada"
}

const stopRequestCloseReasonLabels = {
    stop_passed: "El vehículo superó el paradero solicitado",
    trip_ended: "El viaje del vehículo finalizó",
    cancelled: "Cancelaste la solicitud",
    unlinked: "Te desvinculaste antes de llegar al paradero"
}

const squaredDistance = (latitudeA, longitudeA, latitudeB, longitudeB) => {
    const longitudeScale = Math.cos(((latitudeA + latitudeB) / 2) * Math.PI / 180)
    return (latitudeA - latitudeB) ** 2 + ((longitudeA - longitudeB) * longitudeScale) ** 2
}

const tripInclude = {
    model: Trip,
    as: "trip",
    required: true,
    include: [
        {
            model: Route,
            as: "route",
            required: true,
            include: [{ model: Line, as: "line", required: true }]
        },
        {
            model: Vehicle,
            as: "vehicle",
            required: true
        }
    ]
}

class TripsService {
    async linkVehicle({ code, method, auth, guestToken }) {
        if (auth && auth.role !== "passenger") {
            throw new HttpError(403, "Solo las cuentas de pasajero pueden vincularse a un vehículo.")
        }

        const trip = await this.findActiveTrip(String(code).trim().toUpperCase())
        const active = auth
            ? await this.findActiveLink({ auth })
            : guestToken
                ? await this.findActiveLink({ guestToken })
                : null

        if (active && active.tripId === trip.id) {
            return { link: active, created: false, guestToken: active.guestToken }
        }

        if (active) await this.endLink(active, "unlinked")

        const token = auth ? null : active?.guestToken || crypto.randomUUID()
        const link = await TripLink.create({
            tripId: trip.id,
            userId: auth?.userId ?? null,
            guestToken: token,
            method: method || TripLink.METHODS[0]
        })

        return { link, trip, created: true, guestToken: token }
    }

    async getActiveLink({ auth, guestToken }) {
        const link = await this.findActiveLink({ auth, guestToken })

        if (!link) return null

        if (link.trip.status !== "in_progress") {
            await this.endLink(link, "trip_ended")
            return null
        }

        return link
    }

    async unlink({ auth, guestToken }) {
        const link = await this.findActiveLink({ auth, guestToken })

        if (!link) {
            throw new HttpError(404, "No tienes una vinculación activa.")
        }

        await this.endLink(link, "unlinked")

        return link
    }

    async listDestinations({ auth, guestToken }) {
        const link = await this.requireActiveLink({ auth, guestToken })
        const routeStops = await this.findRouteStops(link.trip.routeId)
        const passedPosition = this.passedPosition(link.trip, routeStops)
        const currentRequest = await this.closePassedRequest(
            await this.findPendingRequest(link.id),
            routeStops,
            passedPosition
        )

        return {
            linkId: link.id,
            trip: {
                id: link.trip.id,
                status: link.trip.status,
                startedAt: link.trip.startedAt,
                lastPositionAt: link.trip.lastPositionAt,
                lastLocation: link.trip.lastLatitude != null && link.trip.lastLongitude != null
                    ? { latitude: link.trip.lastLatitude, longitude: link.trip.lastLongitude }
                    : null
            },
            line: formatLine(link.trip.route.line),
            route: formatRoute(link.trip.route),
            currentRequest: currentRequest ? this.formatStopRequest(currentRequest) : null,
            destinations: routeStops
                .filter((routeStop) => routeStop.position > passedPosition && routeStop.stop.status === "active")
                .map((routeStop) => ({
                    position: routeStop.position,
                    ...formatStopSummary(routeStop.stop),
                    latitude: routeStop.stop.latitude,
                    longitude: routeStop.stop.longitude
                }))
        }
    }

    async getStopRequest({ auth, guestToken }) {
        const link = await this.requireActiveLink({ auth, guestToken })
        const routeStops = await this.findRouteStops(link.trip.routeId)
        const request = await this.closePassedRequest(
            await this.findPendingRequest(link.id),
            routeStops,
            this.passedPosition(link.trip, routeStops)
        )

        return request
    }

    async requestStop({ auth, guestToken, stopId }) {
        const link = await this.requireActiveLink({ auth, guestToken })
        const routeStops = await this.findRouteStops(link.trip.routeId)
        const routeStop = routeStops.find((item) => item.stopId === Number(stopId))

        if (!routeStop || routeStop.stop.status !== "active") {
            throw new HttpError(404, "No encontramos ese paradero en el recorrido del viaje.")
        }

        const passedPosition = this.passedPosition(link.trip, routeStops)
        const pending = await this.closePassedRequest(
            await this.findPendingRequest(link.id),
            routeStops,
            passedPosition
        )

        if (routeStop.position <= passedPosition) {
            throw new HttpError(409, "El vehículo ya superó ese paradero. Elige uno más adelante.")
        }

        if (pending && pending.stopId === routeStop.stopId) {
            return { request: pending, created: false, changed: false }
        }

        if (pending) {
            await pending.update({
                status: "closed",
                closeReason: "cancelled",
                closedAt: new Date()
            })
        }

        const request = await StopRequest.create({
            tripLinkId: link.id,
            stopId: routeStop.stopId
        })

        request.stop = routeStop.stop

        return { request, created: true, changed: Boolean(pending) }
    }

    async cancelStopRequest({ auth, guestToken }) {
        const link = await this.requireActiveLink({ auth, guestToken })
        const request = await this.findPendingRequest(link.id)

        if (!request) {
            throw new HttpError(404, "No tienes una solicitud de parada pendiente.")
        }

        await request.update({
            status: "closed",
            closeReason: "cancelled",
            closedAt: new Date()
        })

        return request
    }

    async requireActiveLink({ auth, guestToken }) {
        const link = await this.getActiveLink({ auth, guestToken })

        if (!link) {
            throw new HttpError(404, "No tienes una vinculación activa.")
        }

        return link
    }

    async findRouteStops(routeId) {
        return RouteStop.findAll({
            where: { routeId },
            include: [{ model: Stop, as: "stop", required: true }],
            order: [["position", "ASC"]]
        })
    }

    async findPendingRequest(tripLinkId) {
        return StopRequest.findOne({
            where: {
                tripLinkId,
                status: { [Op.ne]: "closed" }
            },
            include: [{ model: Stop, as: "stop" }],
            order: [["requestedAt", "DESC"], ["id", "DESC"]]
        })
    }

    async closePassedRequest(request, routeStops, passedPosition) {
        if (!request) return null

        const routeStop = routeStops.find((item) => item.stopId === request.stopId)

        if (!routeStop || routeStop.position > passedPosition) return request

        await request.update({
            status: "closed",
            closeReason: "stop_passed",
            closedAt: new Date()
        })

        return null
    }

    passedPosition(trip, routeStops) {
        if (trip.lastLatitude == null || trip.lastLongitude == null || !routeStops.length) return 0

        let nearest = routeStops[0]
        let nearestDistance = squaredDistance(
            trip.lastLatitude,
            trip.lastLongitude,
            nearest.stop.latitude,
            nearest.stop.longitude
        )

        for (const routeStop of routeStops.slice(1)) {
            const currentDistance = squaredDistance(
                trip.lastLatitude,
                trip.lastLongitude,
                routeStop.stop.latitude,
                routeStop.stop.longitude
            )

            if (currentDistance < nearestDistance) {
                nearest = routeStop
                nearestDistance = currentDistance
            }
        }

        return nearest.position - 1
    }

    async findActiveTrip(code) {
        const vehicle = await Vehicle.findOne({ where: { code } })

        if (!vehicle) {
            throw new HttpError(404, "No encontramos un vehículo con ese código.")
        }

        const trip = await Trip.findOne({
            where: {
                vehicleId: vehicle.id,
                status: "in_progress"
            },
            include: [
                {
                    model: Route,
                    as: "route",
                    required: true,
                    where: { status: "active" },
                    include: [{ model: Line, as: "line", required: true, where: visibleLineWhere }]
                },
                {
                    model: Vehicle,
                    as: "vehicle",
                    required: true
                }
            ]
        })

        if (!trip) {
            throw new HttpError(409, `El vehículo ${vehicle.code} no tiene un viaje activo en este momento.`)
        }

        return trip
    }

    async findActiveLink({ auth, guestToken }) {
        const where = { endedAt: null }

        if (auth) {
            if (auth.role !== "passenger") return null
            where.userId = auth.userId
        } else if (guestToken) {
            where.userId = null
            where.guestToken = guestToken
        } else {
            return null
        }

        return TripLink.findOne({
            where,
            include: [tripInclude],
            order: [["linkedAt", "DESC"], ["id", "DESC"]]
        })
    }

    async endLink(link, endReason) {
        const endedAt = new Date()

        await link.update({ endedAt, endReason })
        await StopRequest.update(
            { status: "closed", closeReason: endReason, closedAt: endedAt },
            { where: { tripLinkId: link.id, status: { [Op.ne]: "closed" } } }
        )
    }

    formatLink(link, trip = link.trip) {
        return {
            id: link.id,
            method: link.method,
            methodLabel: methodLabels[link.method] ?? link.method,
            linkedAt: link.linkedAt,
            guestToken: link.guestToken ?? null,
            trip: {
                id: trip.id,
                status: trip.status,
                startedAt: trip.startedAt,
                lastPositionAt: trip.lastPositionAt,
                lastLocation: trip.lastLatitude != null && trip.lastLongitude != null
                    ? { latitude: trip.lastLatitude, longitude: trip.lastLongitude }
                    : null,
                vehicle: {
                    id: trip.vehicle.id,
                    code: trip.vehicle.code,
                    plate: trip.vehicle.plate
                },
                line: formatLine(trip.route.line),
                route: formatRoute(trip.route)
            }
        }
    }

    formatStopRequest(request) {
        return {
            id: request.id,
            status: request.status,
            statusLabel: stopRequestStatusLabels[request.status] ?? request.status,
            closeReason: request.closeReason,
            closeReasonLabel: request.closeReason
                ? stopRequestCloseReasonLabels[request.closeReason] ?? request.closeReason
                : null,
            requestedAt: request.requestedAt,
            closedAt: request.closedAt,
            stop: request.stop
                ? {
                    ...formatStopSummary(request.stop),
                    status: request.stop.status
                }
                : null
        }
    }
}

module.exports = new TripsService()
