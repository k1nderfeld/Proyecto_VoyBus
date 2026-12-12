const adminFleetService = require("../services/adminFleet.services")
const respondWithError = require("../utils/respondWithError")
const { parsePagination } = require("../utils/pagination")

const DEFAULT_LIMIT = 20

const optionalId = (value) => (value ? Number(value) : null)

const optionalBoolean = (value) => (value === undefined || value === "" ? undefined : value === "true")

const listDrivers = async (req, res) => {
    try {
        const result = await adminFleetService.listDrivers({
            search: req.query.search,
            status: req.query.status,
            ...parsePagination(req.query, DEFAULT_LIMIT)
        })
        let message = "Conductores obtenidos correctamente."

        if (!result.pagination.total) {
            message = result.search
                ? "No encontramos conductores que coincidan con la búsqueda."
                : "No hay conductores registrados."
        }

        return res.json({ success: true, message, data: result })
    } catch (error) {
        return respondWithError(res, error, "No se pudieron cargar los conductores. Inténtalo nuevamente.")
    }
}

const getDriver = async (req, res) => {
    try {
        const driver = await adminFleetService.getDriver(Number(req.params.id))

        return res.json({ success: true, message: "Conductor obtenido correctamente.", data: driver })
    } catch (error) {
        return respondWithError(res, error, "No se pudo cargar el conductor. Inténtalo nuevamente.")
    }
}

const createDriver = async (req, res) => {
    try {
        const { name, driverCode, email, phone, password, status } = req.body
        const driver = await adminFleetService.createDriver({ name, driverCode, email, phone, password, status })

        return res.status(201).json({ success: true, message: "Conductor registrado correctamente.", data: driver })
    } catch (error) {
        return respondWithError(res, error, "No se pudo registrar el conductor. Inténtalo nuevamente.")
    }
}

const updateDriver = async (req, res) => {
    try {
        const { name, driverCode, email, phone, status } = req.body
        const driver = await adminFleetService.updateDriver(Number(req.params.id), {
            name,
            driverCode,
            email,
            phone,
            status
        })

        return res.json({ success: true, message: "Conductor actualizado correctamente.", data: driver })
    } catch (error) {
        return respondWithError(res, error, "No se pudo actualizar el conductor. Inténtalo nuevamente.")
    }
}

const enableDriver = async (req, res) => {
    try {
        const driver = await adminFleetService.setDriverStatus(Number(req.params.id), "active")

        return res.json({ success: true, message: "Conductor habilitado correctamente.", data: driver })
    } catch (error) {
        return respondWithError(res, error, "No se pudo habilitar el conductor. Inténtalo nuevamente.")
    }
}

const disableDriver = async (req, res) => {
    try {
        const driver = await adminFleetService.setDriverStatus(Number(req.params.id), "disabled")

        return res.json({ success: true, message: "Conductor deshabilitado correctamente.", data: driver })
    } catch (error) {
        return respondWithError(res, error, "No se pudo deshabilitar el conductor. Inténtalo nuevamente.")
    }
}

const listVehicles = async (req, res) => {
    try {
        const result = await adminFleetService.listVehicles({
            search: req.query.search,
            status: req.query.status,
            enabled: optionalBoolean(req.query.enabled),
            ...parsePagination(req.query, DEFAULT_LIMIT)
        })
        let message = "Vehículos obtenidos correctamente."

        if (!result.pagination.total) {
            message = result.search
                ? "No encontramos vehículos que coincidan con la búsqueda."
                : "No hay vehículos registrados."
        }

        return res.json({ success: true, message, data: result })
    } catch (error) {
        return respondWithError(res, error, "No se pudieron cargar los vehículos. Inténtalo nuevamente.")
    }
}

const getVehicle = async (req, res) => {
    try {
        const vehicle = await adminFleetService.getVehicle(Number(req.params.id))

        return res.json({ success: true, message: "Vehículo obtenido correctamente.", data: vehicle })
    } catch (error) {
        return respondWithError(res, error, "No se pudo cargar el vehículo. Inténtalo nuevamente.")
    }
}

const createVehicle = async (req, res) => {
    try {
        const { code, plate, capacity, status, enabled } = req.body
        const vehicle = await adminFleetService.createVehicle(
            { code, plate, capacity, status, enabled },
            req.auth.userId
        )

        return res.status(201).json({ success: true, message: "Vehículo registrado correctamente.", data: vehicle })
    } catch (error) {
        return respondWithError(res, error, "No se pudo registrar el vehículo. Inténtalo nuevamente.")
    }
}

const updateVehicle = async (req, res) => {
    try {
        const { code, plate, capacity, enabled } = req.body
        const vehicle = await adminFleetService.updateVehicle(Number(req.params.id), { code, plate, capacity, enabled })

        return res.json({ success: true, message: "Vehículo actualizado correctamente.", data: vehicle })
    } catch (error) {
        return respondWithError(res, error, "No se pudo actualizar el vehículo. Inténtalo nuevamente.")
    }
}

const enableVehicle = async (req, res) => {
    try {
        const vehicle = await adminFleetService.setVehicleEnabled(Number(req.params.id), true)

        return res.json({ success: true, message: "Vehículo habilitado correctamente.", data: vehicle })
    } catch (error) {
        return respondWithError(res, error, "No se pudo habilitar el vehículo. Inténtalo nuevamente.")
    }
}

const disableVehicle = async (req, res) => {
    try {
        const vehicle = await adminFleetService.setVehicleEnabled(Number(req.params.id), false)

        return res.json({ success: true, message: "Vehículo deshabilitado correctamente.", data: vehicle })
    } catch (error) {
        return respondWithError(res, error, "No se pudo deshabilitar el vehículo. Inténtalo nuevamente.")
    }
}

const updateVehicleStatus = async (req, res) => {
    try {
        const { status, reason } = req.body
        const vehicle = await adminFleetService.updateVehicleStatus(
            Number(req.params.id),
            { status, reason },
            req.auth.userId
        )

        return res.json({ success: true, message: "Estado del vehículo actualizado correctamente.", data: vehicle })
    } catch (error) {
        return respondWithError(res, error, "No se pudo actualizar el estado del vehículo. Inténtalo nuevamente.")
    }
}

const listVehicleStatusHistory = async (req, res) => {
    try {
        const result = await adminFleetService.listVehicleStatusHistory(Number(req.params.id), {
            source: req.query.source,
            ...parsePagination(req.query, DEFAULT_LIMIT)
        })

        return res.json({
            success: true,
            message: result.pagination.total
                ? "Historial de estados obtenido correctamente."
                : "El vehículo no tiene cambios de estado registrados.",
            data: result
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo cargar el historial del vehículo. Inténtalo nuevamente.")
    }
}

const listObservations = async (req, res) => {
    try {
        const result = await adminFleetService.listObservations({
            vehicleId: optionalId(req.query.vehicleId),
            driverId: optionalId(req.query.driverId),
            ...parsePagination(req.query, DEFAULT_LIMIT)
        })

        return res.json({
            success: true,
            message: result.pagination.total
                ? "Observaciones obtenidas correctamente."
                : "No hay observaciones registradas por los conductores.",
            data: result
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudieron cargar las observaciones. Inténtalo nuevamente.")
    }
}

const listIncidents = async (req, res) => {
    try {
        const result = await adminFleetService.listIncidents({
            vehicleId: optionalId(req.query.vehicleId),
            driverId: optionalId(req.query.driverId),
            category: req.query.category,
            status: req.query.status,
            ...parsePagination(req.query, DEFAULT_LIMIT)
        })

        return res.json({
            success: true,
            message: result.pagination.total
                ? "Incidencias obtenidas correctamente."
                : "No hay incidencias registradas.",
            data: result
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudieron cargar las incidencias. Inténtalo nuevamente.")
    }
}

const updateIncidentStatus = async (req, res) => {
    try {
        const incident = await adminFleetService.updateIncidentStatus(Number(req.params.id), req.body.status)

        return res.json({
            success: true,
            message: incident.status === "resolved"
                ? "Incidencia marcada como resuelta."
                : "Incidencia reabierta.",
            data: incident
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo actualizar la incidencia. Inténtalo nuevamente.")
    }
}

module.exports = {
    listDrivers,
    getDriver,
    createDriver,
    updateDriver,
    enableDriver,
    disableDriver,
    listVehicles,
    getVehicle,
    createVehicle,
    updateVehicle,
    enableVehicle,
    disableVehicle,
    updateVehicleStatus,
    listVehicleStatusHistory,
    listObservations,
    listIncidents,
    updateIncidentStatus
}
