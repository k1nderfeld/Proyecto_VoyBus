const crypto = require("crypto")
const { Op } = require("sequelize")
const { TripLink, Trip, Route, Line, Vehicle, StopRequest } = require("../models")
const HttpError = require("../utils/HttpError")
const { formatLine, formatRoute } = require("../utils/networkFormat")
const { visibleLineWhere } = require("../utils/networkQueries")

const methodLabels = {
    qr: "Código QR",
    manual: "Vinculación manual"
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
}

module.exports = new TripsService()
