const adminShiftsService = require("../services/adminShifts.services")
const respondWithError = require("../utils/respondWithError")
const { parsePagination } = require("../utils/pagination")

const DEFAULT_LIMIT = 20

const optionalId = (value) => (value ? Number(value) : null)

const listShifts = async (req, res) => {
    try {
        const result = await adminShiftsService.listShifts({
            driverId: optionalId(req.query.driverId),
            vehicleId: optionalId(req.query.vehicleId),
            status: req.query.status,
            from: req.query.from ? new Date(req.query.from) : null,
            to: req.query.to ? new Date(req.query.to) : null,
            ...parsePagination(req.query, DEFAULT_LIMIT)
        })

        return res.json({
            success: true,
            message: result.pagination.total ? "Turnos obtenidos correctamente." : "No hay turnos registrados.",
            data: result
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudieron cargar los turnos. Inténtalo nuevamente.")
    }
}

const getShift = async (req, res) => {
    try {
        const shift = await adminShiftsService.getShift(Number(req.params.id))

        return res.json({ success: true, message: "Turno obtenido correctamente.", data: shift })
    } catch (error) {
        return respondWithError(res, error, "No se pudo cargar el turno. Inténtalo nuevamente.")
    }
}

const createShift = async (req, res) => {
    try {
        const { driverId, vehicleId, plannedStartAt, plannedEndAt, trips } = req.body
        const shift = await adminShiftsService.createShift({
            driverId: Number(driverId),
            vehicleId: Number(vehicleId),
            plannedStartAt,
            plannedEndAt,
            trips
        })

        return res.status(201).json({ success: true, message: "Turno creado y asignado correctamente.", data: shift })
    } catch (error) {
        return respondWithError(res, error, "No se pudo crear el turno. Inténtalo nuevamente.")
    }
}

const updateShift = async (req, res) => {
    try {
        const { driverId, vehicleId, plannedStartAt, plannedEndAt, trips } = req.body
        const shift = await adminShiftsService.updateShift(Number(req.params.id), {
            driverId: optionalId(driverId),
            vehicleId: optionalId(vehicleId),
            plannedStartAt,
            plannedEndAt,
            trips
        })

        return res.json({ success: true, message: "Turno actualizado correctamente.", data: shift })
    } catch (error) {
        return respondWithError(res, error, "No se pudo actualizar el turno. Inténtalo nuevamente.")
    }
}

const deleteShift = async (req, res) => {
    try {
        const result = await adminShiftsService.deleteShift(Number(req.params.id))

        return res.json({ success: true, message: "Turno eliminado correctamente.", data: result })
    } catch (error) {
        return respondWithError(res, error, "No se pudo eliminar el turno. Inténtalo nuevamente.")
    }
}

const getSettings = async (req, res) => {
    try {
        const settings = await adminShiftsService.getSettings()

        return res.json({ success: true, message: "Parámetros de operación obtenidos correctamente.", data: settings })
    } catch (error) {
        return respondWithError(res, error, "No se pudieron cargar los parámetros de operación.")
    }
}

const updateSettings = async (req, res) => {
    try {
        const settings = await adminShiftsService.updateSettings({
            delayToleranceMinutes: req.body.delayToleranceMinutes
        })

        return res.json({ success: true, message: "Margen de tolerancia actualizado correctamente.", data: settings })
    } catch (error) {
        return respondWithError(res, error, "No se pudo actualizar el margen de tolerancia.")
    }
}

module.exports = {
    listShifts,
    getShift,
    createShift,
    updateShift,
    deleteShift,
    getSettings,
    updateSettings
}
