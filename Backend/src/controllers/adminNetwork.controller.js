const adminNetworkService = require("../services/adminNetwork.services")
const respondWithError = require("../utils/respondWithError")
const { parsePagination } = require("../utils/pagination")

const DEFAULT_LIMIT = 20

const listLines = async (req, res) => {
    try {
        const result = await adminNetworkService.listLines({
            search: req.query.search,
            status: req.query.status,
            ...parsePagination(req.query, DEFAULT_LIMIT)
        })
        let message = "Líneas obtenidas correctamente."

        if (!result.pagination.total) {
            message = result.search
                ? "No encontramos líneas que coincidan con la búsqueda."
                : "No hay líneas registradas."
        }

        return res.json({ success: true, message, data: result })
    } catch (error) {
        return respondWithError(res, error, "No se pudieron cargar las líneas. Inténtalo nuevamente.")
    }
}

const getLine = async (req, res) => {
    try {
        const line = await adminNetworkService.getLine(Number(req.params.id))

        return res.json({ success: true, message: "Línea obtenida correctamente.", data: line })
    } catch (error) {
        return respondWithError(res, error, "No se pudo cargar la línea. Inténtalo nuevamente.")
    }
}

const createLine = async (req, res) => {
    try {
        const { code, name, color, status } = req.body
        const line = await adminNetworkService.createLine({ code, name, color, status })

        return res.status(201).json({ success: true, message: "Línea creada correctamente.", data: line })
    } catch (error) {
        return respondWithError(res, error, "No se pudo crear la línea. Inténtalo nuevamente.")
    }
}

const updateLine = async (req, res) => {
    try {
        const { code, name, color, status } = req.body
        const line = await adminNetworkService.updateLine(Number(req.params.id), { code, name, color, status })

        return res.json({ success: true, message: "Línea actualizada correctamente.", data: line })
    } catch (error) {
        return respondWithError(res, error, "No se pudo actualizar la línea. Inténtalo nuevamente.")
    }
}

const deactivateLine = async (req, res) => {
    try {
        const line = await adminNetworkService.deactivateLine(Number(req.params.id))

        return res.json({ success: true, message: "Línea desactivada correctamente.", data: line })
    } catch (error) {
        return respondWithError(res, error, "No se pudo desactivar la línea. Inténtalo nuevamente.")
    }
}

const listRoutes = async (req, res) => {
    try {
        const result = await adminNetworkService.listRoutes({
            lineId: req.query.lineId ? Number(req.query.lineId) : null,
            status: req.query.status,
            search: req.query.search,
            ...parsePagination(req.query, DEFAULT_LIMIT)
        })
        let message = "Recorridos obtenidos correctamente."

        if (!result.pagination.total) {
            message = result.search
                ? "No encontramos recorridos que coincidan con la búsqueda."
                : "No hay recorridos registrados."
        }

        return res.json({ success: true, message, data: result })
    } catch (error) {
        return respondWithError(res, error, "No se pudieron cargar los recorridos. Inténtalo nuevamente.")
    }
}

const getRoute = async (req, res) => {
    try {
        const route = await adminNetworkService.getRoute(Number(req.params.id))

        return res.json({ success: true, message: "Recorrido obtenido correctamente.", data: route })
    } catch (error) {
        return respondWithError(res, error, "No se pudo cargar el recorrido. Inténtalo nuevamente.")
    }
}

const createRoute = async (req, res) => {
    try {
        const { lineId, name, direction, status, stopIds, schedules } = req.body
        const route = await adminNetworkService.createRoute({
            lineId: Number(lineId),
            name,
            direction,
            status,
            stopIds,
            schedules
        })

        return res.status(201).json({ success: true, message: "Recorrido creado correctamente.", data: route })
    } catch (error) {
        return respondWithError(res, error, "No se pudo crear el recorrido. Inténtalo nuevamente.")
    }
}

const updateRoute = async (req, res) => {
    try {
        const { name, direction, status } = req.body
        const route = await adminNetworkService.updateRoute(Number(req.params.id), { name, direction, status })

        return res.json({ success: true, message: "Recorrido actualizado correctamente.", data: route })
    } catch (error) {
        return respondWithError(res, error, "No se pudo actualizar el recorrido. Inténtalo nuevamente.")
    }
}

const deactivateRoute = async (req, res) => {
    try {
        const route = await adminNetworkService.deactivateRoute(Number(req.params.id))

        return res.json({ success: true, message: "Recorrido desactivado correctamente.", data: route })
    } catch (error) {
        return respondWithError(res, error, "No se pudo desactivar el recorrido. Inténtalo nuevamente.")
    }
}

const replaceRouteStops = async (req, res) => {
    try {
        const route = await adminNetworkService.replaceRouteStops(Number(req.params.id), req.body.stopIds)

        return res.json({ success: true, message: "Paraderos del recorrido actualizados correctamente.", data: route })
    } catch (error) {
        return respondWithError(res, error, "No se pudieron actualizar los paraderos del recorrido. Inténtalo nuevamente.")
    }
}

const replaceRouteSchedules = async (req, res) => {
    try {
        const route = await adminNetworkService.replaceRouteSchedules(Number(req.params.id), req.body.schedules)

        return res.json({ success: true, message: "Horarios del recorrido actualizados correctamente.", data: route })
    } catch (error) {
        return respondWithError(res, error, "No se pudieron actualizar los horarios del recorrido. Inténtalo nuevamente.")
    }
}

const listStops = async (req, res) => {
    try {
        const result = await adminNetworkService.listStops({
            search: req.query.search,
            status: req.query.status,
            ...parsePagination(req.query, DEFAULT_LIMIT)
        })
        let message = "Paraderos obtenidos correctamente."

        if (!result.pagination.total) {
            message = result.search
                ? "No encontramos paraderos que coincidan con la búsqueda."
                : "No hay paraderos registrados."
        }

        return res.json({ success: true, message, data: result })
    } catch (error) {
        return respondWithError(res, error, "No se pudieron cargar los paraderos. Inténtalo nuevamente.")
    }
}

const getStop = async (req, res) => {
    try {
        const stop = await adminNetworkService.getStop(Number(req.params.id))

        return res.json({ success: true, message: "Paradero obtenido correctamente.", data: stop })
    } catch (error) {
        return respondWithError(res, error, "No se pudo cargar el paradero. Inténtalo nuevamente.")
    }
}

const createStop = async (req, res) => {
    try {
        const { code, name, latitude, longitude, status } = req.body
        const stop = await adminNetworkService.createStop({ code, name, latitude, longitude, status })

        return res.status(201).json({ success: true, message: "Paradero creado correctamente.", data: stop })
    } catch (error) {
        return respondWithError(res, error, "No se pudo crear el paradero. Inténtalo nuevamente.")
    }
}

const updateStop = async (req, res) => {
    try {
        const { code, name, latitude, longitude, status } = req.body
        const stop = await adminNetworkService.updateStop(Number(req.params.id), {
            code,
            name,
            latitude,
            longitude,
            status
        })

        return res.json({ success: true, message: "Paradero actualizado correctamente.", data: stop })
    } catch (error) {
        return respondWithError(res, error, "No se pudo actualizar el paradero. Inténtalo nuevamente.")
    }
}

const deactivateStop = async (req, res) => {
    try {
        const stop = await adminNetworkService.deactivateStop(Number(req.params.id))

        return res.json({ success: true, message: "Paradero desactivado correctamente.", data: stop })
    } catch (error) {
        return respondWithError(res, error, "No se pudo desactivar el paradero. Inténtalo nuevamente.")
    }
}

module.exports = {
    listLines,
    getLine,
    createLine,
    updateLine,
    deactivateLine,
    listRoutes,
    getRoute,
    createRoute,
    updateRoute,
    deactivateRoute,
    replaceRouteStops,
    replaceRouteSchedules,
    listStops,
    getStop,
    createStop,
    updateStop,
    deactivateStop
}
