const { Op } = require("sequelize")
const db = require("../config/database")
const { Line, Route, RouteStop, RouteSchedule, Stop, Trip } = require("../models")
const HttpError = require("../utils/HttpError")
const { formatLine, formatStopSummary, formatSchedules } = require("../utils/networkFormat")
const { directionLabels } = require("../config/network")
const { byDirection } = require("../utils/networkQueries")
const { normalizeSearchText, searchTextContains } = require("../utils/search")
const { paginationOffset, buildPagination } = require("../utils/pagination")

const statusLabels = {
    active: "Activo",
    inactive: "Inactivo"
}

const tripsInProgressMessage = (count) =>
    count === 1
        ? "El recorrido tiene un viaje en curso. Podrás cambiarlo cuando termine."
        : `El recorrido tiene ${count} viajes en curso. Podrás cambiarlo cuando terminen.`

const definedValues = (changes) =>
    Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined))

const groupById = (items, key) => {
    const grouped = new Map()

    for (const item of items) {
        if (!grouped.has(item[key])) grouped.set(item[key], [])
        grouped.get(item[key]).push(item)
    }

    return grouped
}

class AdminNetworkService {
    async listLines({ search, status, page, limit }) {
        const term = normalizeSearchText(search)
        const where = {}

        if (status) where.status = status
        if (term) where[Op.and] = [searchTextContains("searchText", term)]

        const { rows, count } = await Line.findAndCountAll({
            where,
            order: [["code", "ASC"], ["id", "ASC"]],
            limit,
            offset: paginationOffset({ page, limit })
        })

        const routes = rows.length
            ? await Route.findAll({
                where: { lineId: rows.map((line) => line.id) },
                order: [["lineId", "ASC"], ["direction", "ASC"], ["id", "ASC"]]
            })
            : []

        routes.sort(byDirection)
        const routesByLine = groupById(routes, "lineId")

        return {
            items: rows.map((line) => this.formatLineSummary(line, routesByLine.get(line.id) || [])),
            pagination: buildPagination({ page, limit }, count),
            search: term || null
        }
    }

    async getLine(lineId) {
        const line = await this.findLine(lineId)
        const routes = await Route.findAll({
            where: { lineId: line.id },
            include: [{ model: RouteSchedule, as: "schedules" }]
        })

        routes.sort(byDirection)
        const routeIds = routes.map((route) => route.id)
        const [stopsByRoute, tripsByRoute] = await Promise.all([
            this.findRouteStops(routeIds),
            this.countTripsInProgress(routeIds)
        ])

        return {
            ...formatLine(line),
            routeCount: routes.length,
            routes: routes.map((route) =>
                this.formatRouteDetail(
                    route,
                    stopsByRoute.get(route.id) || [],
                    route.schedules,
                    tripsByRoute.get(route.id) || 0
                )
            )
        }
    }

    async createLine({ code, name, color, status }) {
        const normalizedCode = String(code).trim().toUpperCase()

        if (await Line.findOne({ where: { code: normalizedCode } })) {
            throw new HttpError(409, "Ya existe una línea con ese código.", { field: "code" })
        }

        const line = await Line.create({
            code: normalizedCode,
            name,
            color,
            status: status || Line.STATUSES[0]
        })

        return this.formatLineSummary(line, [])
    }

    async updateLine(lineId, changes) {
        const line = await this.findLine(lineId)
        const values = definedValues(changes)

        if (values.code) {
            const normalizedCode = String(values.code).trim().toUpperCase()

            if (
                normalizedCode !== line.code &&
                await Line.findOne({ where: { code: normalizedCode } })
            ) {
                throw new HttpError(409, "Ya existe una línea con ese código.", { field: "code" })
            }

            values.code = normalizedCode
        }

        if (Object.keys(values).length) await line.update(values)

        return this.getLine(line.id)
    }

    async deactivateLine(lineId) {
        const line = await this.findLine(lineId)

        if (line.status !== "inactive") await line.update({ status: "inactive" })

        return this.getLine(line.id)
    }

    async listRoutes({ lineId, status, search, page, limit }) {
        const term = String(search ?? "").trim()
        const where = {}

        if (lineId) where.lineId = lineId
        if (status) where.status = status
        if (term) where.name = { [Op.like]: `%${term}%` }

        const { rows, count } = await Route.findAndCountAll({
            where,
            include: [{ model: Line, as: "line", required: true }],
            order: [["lineId", "ASC"], ["direction", "ASC"], ["id", "ASC"]],
            limit,
            offset: paginationOffset({ page, limit })
        })

        const stopCounts = await this.countRouteStops(rows.map((route) => route.id))

        return {
            items: rows.map((route) => this.formatRouteSummary(route, stopCounts.get(route.id) || 0)),
            pagination: buildPagination({ page, limit }, count),
            search: term || null
        }
    }

    async getRoute(routeId) {
        const route = await Route.findByPk(routeId, {
            include: [
                { model: Line, as: "line", required: true },
                { model: RouteSchedule, as: "schedules" }
            ]
        })

        if (!route) {
            throw new HttpError(404, "No encontramos ese recorrido.")
        }

        const [stopsByRoute, tripsByRoute] = await Promise.all([
            this.findRouteStops([route.id]),
            this.countTripsInProgress([route.id])
        ])

        return this.formatRouteDetail(
            route,
            stopsByRoute.get(route.id) || [],
            route.schedules,
            tripsByRoute.get(route.id) || 0
        )
    }

    async createRoute({ lineId, name, direction, status, stopIds, schedules }) {
        const line = await this.findLine(lineId)

        if (await Route.findOne({ where: { lineId: line.id, direction } })) {
            throw new HttpError(409, "La línea ya tiene un recorrido en ese sentido.", { field: "direction" })
        }

        const stops = stopIds ? await this.findStops(stopIds) : null
        const scheduleRows = schedules ? this.buildSchedules(schedules) : null
        let route

        await db.transaction(async (transaction) => {
            route = await Route.create({
                lineId: line.id,
                name,
                direction,
                status: status || Route.STATUSES[0]
            }, { transaction })

            if (stops && stops.length) {
                await RouteStop.bulkCreate(
                    stops.map((stop, index) => ({
                        routeId: route.id,
                        stopId: stop.id,
                        position: index + 1
                    })),
                    { transaction }
                )
            }

            if (scheduleRows && scheduleRows.length) {
                await RouteSchedule.bulkCreate(
                    scheduleRows.map((schedule) => ({ ...schedule, routeId: route.id })),
                    { transaction }
                )
            }
        })

        return this.getRoute(route.id)
    }

    async updateRoute(routeId, changes) {
        const route = await this.findRoute(routeId)
        const values = definedValues(changes)

        if (values.direction && values.direction !== route.direction) {
            if (await Route.findOne({ where: { lineId: route.lineId, direction: values.direction } })) {
                throw new HttpError(409, "La línea ya tiene un recorrido en ese sentido.", { field: "direction" })
            }

            await this.ensureNoTripsInProgress(route, "direction")
        }

        if (Object.keys(values).length) await route.update(values)

        return this.getRoute(route.id)
    }

    async deactivateRoute(routeId) {
        const route = await this.findRoute(routeId)

        if (route.status !== "inactive") await route.update({ status: "inactive" })

        return this.getRoute(route.id)
    }

    // Los viajes en curso siguen el orden de paraderos con que comenzaron (avance, solicitudes de parada),
    // por lo que no se cambian los paraderos de un recorrido mientras tenga viajes en curso (ERS ADM-01).
    async replaceRouteStops(routeId, stopIds) {
        const route = await this.findRoute(routeId)
        await this.ensureNoTripsInProgress(route, "stopIds")
        const currentStops = await RouteStop.findAll({ where: { routeId: route.id }, attributes: ["stopId"] })
        const stops = await this.findStops(stopIds, { keepInactiveIds: currentStops.map((routeStop) => routeStop.stopId) })

        await db.transaction(async (transaction) => {
            await RouteStop.destroy({ where: { routeId: route.id }, transaction })

            if (stops.length) {
                await RouteStop.bulkCreate(
                    stops.map((stop, index) => ({
                        routeId: route.id,
                        stopId: stop.id,
                        position: index + 1
                    })),
                    { transaction }
                )
            }
        })

        return this.getRoute(route.id)
    }

    async replaceRouteSchedules(routeId, schedules) {
        const route = await this.findRoute(routeId)
        const scheduleRows = this.buildSchedules(schedules)

        await db.transaction(async (transaction) => {
            await RouteSchedule.destroy({ where: { routeId: route.id }, transaction })

            if (scheduleRows.length) {
                await RouteSchedule.bulkCreate(
                    scheduleRows.map((schedule) => ({ ...schedule, routeId: route.id })),
                    { transaction }
                )
            }
        })

        return this.getRoute(route.id)
    }

    async listStops({ search, status, page, limit }) {
        const term = normalizeSearchText(search)
        const where = {}

        if (status) where.status = status
        if (term) where[Op.and] = [searchTextContains("searchText", term)]

        const { rows, count } = await Stop.findAndCountAll({
            where,
            order: [["code", "ASC"], ["id", "ASC"]],
            limit,
            offset: paginationOffset({ page, limit })
        })

        return {
            items: rows.map((stop) => this.formatStop(stop)),
            pagination: buildPagination({ page, limit }, count),
            search: term || null
        }
    }

    async getStop(stopId) {
        const stop = await this.findStop(stopId)
        const routeStops = await RouteStop.findAll({
            where: { stopId: stop.id },
            include: [{
                model: Route,
                as: "route",
                required: true,
                include: [{ model: Line, as: "line", required: true }]
            }],
            order: [["routeId", "ASC"]]
        })

        return {
            ...this.formatStop(stop),
            lines: routeStops.map((routeStop) => ({
                line: formatLine(routeStop.route.line),
                route: {
                    id: routeStop.route.id,
                    name: routeStop.route.name,
                    direction: routeStop.route.direction,
                    directionLabel: directionLabels[routeStop.route.direction],
                    status: routeStop.route.status,
                    statusLabel: statusLabels[routeStop.route.status] ?? routeStop.route.status,
                    position: routeStop.position
                }
            }))
        }
    }

    async createStop({ code, name, latitude, longitude, status }) {
        const normalizedCode = String(code).trim().toUpperCase()

        if (await Stop.findOne({ where: { code: normalizedCode } })) {
            throw new HttpError(409, "Ya existe un paradero con ese código.", { field: "code" })
        }

        const stop = await Stop.create({
            code: normalizedCode,
            name,
            latitude,
            longitude,
            status: status || Stop.STATUSES[0]
        })

        return this.formatStop(stop)
    }

    async updateStop(stopId, changes) {
        const stop = await this.findStop(stopId)
        const values = definedValues(changes)

        if (values.code) {
            const normalizedCode = String(values.code).trim().toUpperCase()

            if (
                normalizedCode !== stop.code &&
                await Stop.findOne({ where: { code: normalizedCode } })
            ) {
                throw new HttpError(409, "Ya existe un paradero con ese código.", { field: "code" })
            }

            values.code = normalizedCode
        }

        if (Object.keys(values).length) await stop.update(values)

        return this.getStop(stop.id)
    }

    async deactivateStop(stopId) {
        const stop = await this.findStop(stopId)

        if (stop.status !== "inactive") await stop.update({ status: "inactive" })

        return this.getStop(stop.id)
    }

    async findLine(lineId) {
        const line = await Line.findByPk(lineId)

        if (!line) {
            throw new HttpError(404, "No encontramos esa línea.")
        }

        return line
    }

    async findRoute(routeId) {
        const route = await Route.findByPk(routeId)

        if (!route) {
            throw new HttpError(404, "No encontramos ese recorrido.")
        }

        return route
    }

    async findStop(stopId) {
        const stop = await Stop.findByPk(stopId)

        if (!stop) {
            throw new HttpError(404, "No encontramos ese paradero.")
        }

        return stop
    }

    // Un paradero inactivo no se agrega a un recorrido (ERS ADM-01); keepInactiveIds son los que el recorrido
    // ya tenía, que se pueden conservar o reordenar.
    async findStops(stopIds, { keepInactiveIds = [] } = {}) {
        const ids = [...new Set(stopIds.map(Number))]
        const stops = await Stop.findAll({ where: { id: ids } })
        const stopsById = new Map(stops.map((stop) => [stop.id, stop]))
        const missing = ids.filter((id) => !stopsById.has(id))

        if (missing.length) {
            throw new HttpError(404, `No encontramos los paraderos indicados: ${missing.join(", ")}.`)
        }

        const kept = new Set(keepInactiveIds)
        const inactive = stops.filter((stop) => stop.status !== "active" && !kept.has(stop.id))

        if (inactive.length) {
            const names = inactive.map((stop) => `${stop.name} (${stop.code})`).join(", ")
            throw new HttpError(
                409,
                inactive.length === 1
                    ? `El paradero ${names} está inactivo y no se puede agregar al recorrido.`
                    : `Los paraderos ${names} están inactivos y no se pueden agregar al recorrido.`,
                { field: "stopIds" }
            )
        }

        return ids.map((id) => stopsById.get(id))
    }

    async findRouteStops(routeIds) {
        if (!routeIds.length) return new Map()

        const routeStops = await RouteStop.findAll({
            where: { routeId: routeIds },
            include: [{ model: Stop, as: "stop", required: true }],
            order: [["routeId", "ASC"], ["position", "ASC"]]
        })

        return groupById(routeStops, "routeId")
    }

    async countTripsInProgress(routeIds) {
        const counts = new Map()

        if (!routeIds.length) return counts

        const trips = await Trip.findAll({
            attributes: ["routeId"],
            where: { routeId: routeIds, status: "in_progress" }
        })

        for (const trip of trips) {
            counts.set(trip.routeId, (counts.get(trip.routeId) || 0) + 1)
        }

        return counts
    }

    async ensureNoTripsInProgress(route, field) {
        const count = (await this.countTripsInProgress([route.id])).get(route.id) || 0

        if (count) {
            throw new HttpError(409, tripsInProgressMessage(count), { field, tripsInProgress: count })
        }
    }

    async countRouteStops(routeIds) {
        const counts = new Map()

        if (!routeIds.length) return counts

        const routeStops = await RouteStop.findAll({
            where: { routeId: routeIds },
            attributes: ["routeId"]
        })

        for (const routeStop of routeStops) {
            counts.set(routeStop.routeId, (counts.get(routeStop.routeId) || 0) + 1)
        }

        return counts
    }

    buildSchedules(schedules) {
        return schedules.map((schedule) => {
            const days = Array.isArray(schedule.days)
                ? schedule.days.map(Number)
                : String(schedule.days).split(",").map(Number)

            return {
                days: [...new Set(days)].sort((a, b) => a - b).join(","),
                startTime: schedule.startTime,
                endTime: schedule.endTime
            }
        })
    }

    formatLineSummary(line, routes) {
        return {
            ...formatLine(line),
            routeCount: routes.length,
            routes: routes.map((route) => ({
                id: route.id,
                name: route.name,
                direction: route.direction,
                directionLabel: directionLabels[route.direction],
                status: route.status,
                statusLabel: statusLabels[route.status] ?? route.status
            }))
        }
    }

    formatRouteSummary(route, stopCount = null) {
        const summary = {
            id: route.id,
            name: route.name,
            direction: route.direction,
            directionLabel: directionLabels[route.direction],
            status: route.status,
            statusLabel: statusLabels[route.status] ?? route.status,
            line: formatLine(route.line)
        }

        if (stopCount !== null) summary.stopCount = stopCount

        return summary
    }

    formatRouteDetail(route, routeStops, schedules = [], tripsInProgress = 0) {
        const detail = {
            id: route.id,
            name: route.name,
            direction: route.direction,
            directionLabel: directionLabels[route.direction],
            status: route.status,
            statusLabel: statusLabels[route.status] ?? route.status,
            tripsInProgress,
            stops: routeStops.map((routeStop) => ({
                position: routeStop.position,
                ...formatStopSummary(routeStop.stop),
                latitude: routeStop.stop.latitude,
                longitude: routeStop.stop.longitude,
                status: routeStop.stop.status,
                statusLabel: statusLabels[routeStop.stop.status] ?? routeStop.stop.status
            })),
            schedules: formatSchedules(schedules)
        }

        if (route.line) detail.line = formatLine(route.line)

        return detail
    }

    formatStop(stop) {
        return {
            id: stop.id,
            code: stop.code,
            name: stop.name,
            latitude: stop.latitude,
            longitude: stop.longitude,
            status: stop.status,
            statusLabel: statusLabels[stop.status] ?? stop.status
        }
    }
}

module.exports = new AdminNetworkService()
