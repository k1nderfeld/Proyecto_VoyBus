const { Op } = require("sequelize")
const { Trip, Route, Line, Vehicle, User, Shift, ShiftTrip, Incident, StopRequest, TripLink } = require("../models")
const HttpError = require("../utils/HttpError")
const tripsService = require("./trips.services")
const driverTripsService = require("./driverTrips.services")
const shiftsService = require("./shifts.services")
const incidentsService = require("./incidents.services")
const operationSettingsService = require("./operationSettings.services")
const { formatLine, formatRoute, formatStopSummary } = require("../utils/networkFormat")
const { getPassedPosition } = require("../utils/tripProgress")
const { buildShiftCompliance } = require("../utils/shiftCompliance")
const { operationConfig, vehicleStatusLabels } = require("../config/operation")

const MINUTE_MS = 60000
const OVERDUE_LIST_LIMIT = 20

const driverAttributes = ["id", "name", "driverCode", "phone", "status"]

const tripInclude = [
    { model: Route, as: "route", required: true, include: [{ model: Line, as: "line", required: true }] },
    { model: Vehicle, as: "vehicle", required: true },
    { model: User, as: "driver", attributes: driverAttributes, paranoid: false },
    { model: ShiftTrip, as: "shiftTrip" }
]

const requestCountLabel = (count) => (count === 1 ? "1 solicitud" : `${count} solicitudes`)

class AdminMonitoringService {
    async listVehicles({ lineId, vehicleStatus, staleOnly }) {
        const routeWhere = lineId ? { lineId } : undefined
        const vehicleWhere = vehicleStatus ? { status: vehicleStatus } : undefined

        const trips = await Trip.findAll({
            where: { status: "in_progress" },
            include: [
                {
                    model: Route,
                    as: "route",
                    required: true,
                    where: routeWhere,
                    include: [{ model: Line, as: "line", required: true }]
                },
                { model: Vehicle, as: "vehicle", required: true, where: vehicleWhere },
                { model: User, as: "driver", attributes: driverAttributes, paranoid: false },
                { model: ShiftTrip, as: "shiftTrip" }
            ],
            order: [["lastPositionAt", "DESC"], ["id", "ASC"]]
        })

        const now = new Date()
        const [routeStopsByRoute, requestsByTrip, openIncidents] = await Promise.all([
            this.findRouteStopsByRoute(trips.map((trip) => trip.routeId)),
            this.findOpenRequestsByTrip(trips.map((trip) => trip.id)),
            this.countOpenIncidentsByVehicle(trips.map((trip) => trip.vehicleId))
        ])

        const items = trips
            .map((trip) => {
                const routeStops = routeStopsByRoute.get(trip.routeId) ?? []
                const pendingStops = this.groupPendingStops(trip, routeStops, requestsByTrip.get(trip.id) ?? [])
                const location = driverTripsService.formatLocation(trip, now)

                return {
                    tripId: trip.id,
                    startedAt: trip.startedAt,
                    vehicle: this.formatVehicle(trip.vehicle),
                    driver: this.formatDriver(trip.driver),
                    shiftId: trip.shiftTrip?.shiftId ?? null,
                    line: formatLine(trip.route.line),
                    route: formatRoute(trip.route),
                    location,
                    progress: driverTripsService.formatProgress(trip, routeStops),
                    pendingStopsCount: pendingStops.length,
                    pendingRequestsCount: pendingStops.reduce((total, group) => total + group.requestCount, 0),
                    openIncidents: openIncidents.get(trip.vehicleId) || 0
                }
            })
            .filter((item) => !staleOnly || !item.location || item.location.isStale)

        return {
            items,
            total: items.length,
            staleCount: items.filter((item) => !item.location || item.location.isStale).length,
            staleAfterSeconds: operationConfig.locationStaleSeconds,
            updatedAt: now
        }
    }

    async getVehicle(vehicleId) {
        const vehicle = await Vehicle.findByPk(vehicleId)

        if (!vehicle) {
            throw new HttpError(404, "No encontramos ese vehículo.")
        }

        const now = new Date()
        const trip = await Trip.findOne({
            where: { vehicleId: vehicle.id, status: "in_progress" },
            include: tripInclude
        })

        const shift = await this.findVehicleShift(vehicle.id, trip)
        const toleranceMinutes = await operationSettingsService.getDelayToleranceMinutes()

        const [routeStops, requests, openIncidents, shiftIncidents, driver] = await Promise.all([
            trip ? tripsService.findRouteStops(trip.routeId) : [],
            trip ? this.findOpenRequestsByTrip([trip.id]).then((byTrip) => byTrip.get(trip.id) ?? []) : [],
            Incident.findAll({
                where: { vehicleId: vehicle.id, status: "open" },
                include: this.incidentInclude(),
                order: [["reportedAt", "DESC"], ["id", "DESC"]]
            }),
            shift
                ? Incident.findAll({
                    where: { shiftId: shift.id, status: { [Op.ne]: "open" } },
                    include: this.incidentInclude(),
                    order: [["reportedAt", "DESC"], ["id", "DESC"]]
                })
                : [],
            !trip && shift ? User.findByPk(shift.driverId, { attributes: driverAttributes, paranoid: false }) : null
        ])

        const incidents = [...openIncidents, ...shiftIncidents]
            .sort((a, b) => new Date(b.reportedAt) - new Date(a.reportedAt) || b.id - a.id)

        return {
            vehicle: this.formatVehicle(vehicle),
            inCirculation: Boolean(trip),
            driver: this.formatDriver(trip ? trip.driver : driver),
            shift: shift ? this.formatShift(shift, toleranceMinutes, now) : null,
            trip: trip
                ? {
                    id: trip.id,
                    startedAt: trip.startedAt,
                    line: formatLine(trip.route.line),
                    route: formatRoute(trip.route),
                    location: driverTripsService.formatLocation(trip, now),
                    progress: driverTripsService.formatProgress(trip, routeStops),
                    pendingStops: this.groupPendingStops(trip, routeStops, requests)
                }
                : null,
            incidents: incidents.map((incident) => this.formatIncident(incident)),
            openIncidentsCount: openIncidents.length,
            updatedAt: now
        }
    }

    async getSummary() {
        const now = new Date()
        const toleranceMinutes = await operationSettingsService.getDelayToleranceMinutes()
        const windowMs = operationConfig.shiftTripWindowMinutes * MINUTE_MS

        const [trips, shiftsInProgress, overdueCandidates, upcomingShifts, vehicles, openIncidents, pendingRequests] =
            await Promise.all([
                Trip.findAll({
                    where: { status: "in_progress" },
                    attributes: ["id", "status", "lastLatitude", "lastLongitude", "lastPositionAt"]
                }),
                Shift.count({ where: { status: "in_progress" } }),
                Shift.findAll({
                    where: {
                        status: "planned",
                        plannedStartAt: { [Op.lt]: new Date(now - toleranceMinutes * MINUTE_MS) },
                        plannedEndAt: { [Op.gt]: new Date(now - windowMs) }
                    },
                    include: [
                        { model: Vehicle, as: "vehicle", required: true },
                        { model: User, as: "driver", attributes: driverAttributes, paranoid: false }
                    ],
                    order: [["plannedStartAt", "ASC"], ["id", "ASC"]]
                }),
                Shift.count({
                    where: {
                        status: "planned",
                        plannedStartAt: { [Op.gte]: now, [Op.lt]: new Date(now.getTime() + 24 * 60 * MINUTE_MS) }
                    }
                }),
                Vehicle.findAll({ attributes: ["status", "enabled"] }),
                Incident.count({ where: { status: "open" } }),
                StopRequest.count({
                    where: { status: { [Op.ne]: "closed" } },
                    include: [{
                        model: TripLink,
                        as: "tripLink",
                        required: true,
                        attributes: [],
                        where: { endedAt: null },
                        include: [{ model: Trip, as: "trip", required: true, attributes: [], where: { status: "in_progress" } }]
                    }]
                })
            ])

        const staleTrips = trips.filter((trip) => {
            const location = driverTripsService.formatLocation(trip, now)
            return !location || location.isStale
        })

        const vehiclesByStatus = Object.fromEntries(
            Object.keys(vehicleStatusLabels).map((status) => [status, {
                status,
                statusLabel: vehicleStatusLabels[status],
                count: vehicles.filter((vehicle) => vehicle.enabled && vehicle.status === status).length
            }])
        )

        return {
            vehiclesInCirculation: trips.length,
            staleLocations: staleTrips.length,
            shifts: {
                inProgress: shiftsInProgress,
                overdue: overdueCandidates.length,
                upcomingNext24Hours: upcomingShifts
            },
            overdueShifts: overdueCandidates.slice(0, OVERDUE_LIST_LIMIT).map((shift) => ({
                id: shift.id,
                plannedStartAt: shift.plannedStartAt,
                plannedEndAt: shift.plannedEndAt,
                minutesLate: Math.round((now - shift.plannedStartAt) / MINUTE_MS),
                driver: this.formatDriver(shift.driver),
                vehicle: this.formatVehicle(shift.vehicle)
            })),
            vehicles: {
                total: vehicles.length,
                disabled: vehicles.filter((vehicle) => !vehicle.enabled).length,
                byStatus: Object.values(vehiclesByStatus)
            },
            openIncidents,
            pendingStopRequests: pendingRequests,
            toleranceMinutes,
            staleAfterSeconds: operationConfig.locationStaleSeconds,
            updatedAt: now
        }
    }

    async findVehicleShift(vehicleId, trip) {
        const shiftId = trip?.shiftTrip?.shiftId

        if (shiftId) return driverTripsService.loadShift({ id: shiftId })

        const shift = await Shift.findOne({
            where: { vehicleId, status: "in_progress" },
            order: [["actualStartAt", "DESC"], ["id", "DESC"]]
        })

        return shift ? driverTripsService.loadShift({ id: shift.id }) : null
    }

    async findRouteStopsByRoute(routeIds) {
        const uniqueIds = [...new Set(routeIds)]
        const entries = await Promise.all(
            uniqueIds.map(async (routeId) => [routeId, await tripsService.findRouteStops(routeId)])
        )

        return new Map(entries)
    }

    async findOpenRequestsByTrip(tripIds) {
        const byTrip = new Map()

        if (!tripIds.length) return byTrip

        const requests = await StopRequest.findAll({
            where: { status: { [Op.ne]: "closed" } },
            attributes: ["id", "stopId", "status", "requestedAt"],
            include: [{
                model: TripLink,
                as: "tripLink",
                required: true,
                attributes: ["tripId"],
                where: { tripId: tripIds, endedAt: null }
            }],
            order: [["id", "ASC"]]
        })

        for (const request of requests) {
            const { tripId } = request.tripLink
            if (!byTrip.has(tripId)) byTrip.set(tripId, [])
            byTrip.get(tripId).push(request)
        }

        return byTrip
    }

    async countOpenIncidentsByVehicle(vehicleIds) {
        const counts = new Map()

        if (!vehicleIds.length) return counts

        const incidents = await Incident.findAll({
            attributes: ["vehicleId"],
            where: { vehicleId: [...new Set(vehicleIds)], status: "open" }
        })

        for (const incident of incidents) {
            counts.set(incident.vehicleId, (counts.get(incident.vehicleId) || 0) + 1)
        }

        return counts
    }

    groupPendingStops(trip, routeStops, requests) {
        const passedPosition = getPassedPosition(trip, routeStops)
        const routeStopsById = new Map(routeStops.map((routeStop) => [routeStop.stopId, routeStop]))
        const groups = new Map()

        for (const request of requests) {
            const routeStop = routeStopsById.get(request.stopId)

            if (!routeStop || routeStop.position <= passedPosition) continue

            if (!groups.has(routeStop.stopId)) groups.set(routeStop.stopId, { routeStop, requests: [] })

            groups.get(routeStop.stopId).requests.push(request)
        }

        return [...groups.values()]
            .sort((a, b) => a.routeStop.position - b.routeStop.position)
            .map(({ routeStop, requests: stopRequests }) => ({
                position: routeStop.position,
                stop: {
                    ...formatStopSummary(routeStop.stop),
                    latitude: routeStop.stop.latitude,
                    longitude: routeStop.stop.longitude
                },
                requestCount: stopRequests.length,
                requestCountLabel: requestCountLabel(stopRequests.length),
                firstRequestedAt: stopRequests[0].requestedAt,
                lastRequestedAt: stopRequests[stopRequests.length - 1].requestedAt
            }))
    }

    incidentInclude() {
        return [
            { model: Vehicle, as: "vehicle", required: true },
            { model: User, as: "driver", attributes: driverAttributes, paranoid: false },
            {
                model: Trip,
                as: "trip",
                include: [{ model: Route, as: "route", include: [{ model: Line, as: "line" }] }]
            }
        ]
    }

    formatShift(shift, toleranceMinutes, now) {
        const compliance = buildShiftCompliance(shift, shift.plannedTrips, toleranceMinutes, now)
        const summary = shiftsService.formatSummary(shift, shift.plannedTrips, toleranceMinutes)

        return {
            id: summary.id,
            status: summary.status,
            statusLabel: summary.statusLabel,
            plannedStartAt: summary.plannedStartAt,
            plannedEndAt: summary.plannedEndAt,
            actualStartAt: summary.actualStartAt,
            actualEndAt: summary.actualEndAt,
            compliance: summary.compliance,
            plannedTrips: shift.plannedTrips.map((plannedTrip) =>
                driverTripsService.formatPlannedTrip(plannedTrip, compliance.trips.get(plannedTrip.id))
            )
        }
    }

    formatVehicle(vehicle) {
        return {
            id: vehicle.id,
            code: vehicle.code,
            plate: vehicle.plate,
            capacity: vehicle.capacity,
            status: vehicle.status,
            statusLabel: vehicleStatusLabels[vehicle.status] ?? vehicle.status,
            enabled: vehicle.enabled
        }
    }

    formatDriver(driver) {
        if (!driver) return null

        return {
            id: driver.id,
            name: driver.name,
            driverCode: driver.driverCode,
            phone: driver.phone
        }
    }

    formatIncident(incident) {
        return {
            ...incidentsService.formatIncident(incident),
            driver: this.formatDriver(incident.driver)
        }
    }
}

module.exports = new AdminMonitoringService()
