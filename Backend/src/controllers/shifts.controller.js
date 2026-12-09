const shiftsService = require("../services/shifts.services")
const incidentsService = require("../services/incidents.services")
const respondWithError = require("../utils/respondWithError")
const { parsePagination } = require("../utils/pagination")

// Turnos, estado del vehículo e incidencias del conductor (VEH-03).

const DEFAULT_SHIFTS_LIMIT = 10
const DEFAULT_INCIDENTS_LIMIT = 10

// Aviso adicional cuando el conductor informa que el vehículo no puede circular.
const outOfServiceNotice = (vehicleStatus) =>
    vehicleStatus === "out_of_service" ? " El vehículo quedó fuera de servicio y no podrá iniciar viajes." : ""

const listShifts = async (req, res) => {
    try {
        const scope = req.query.scope === "past" ? "past" : "upcoming"
        const result = await shiftsService.listShifts(req.auth.userId, {
            scope,
            ...parsePagination(req.query, DEFAULT_SHIFTS_LIMIT)
        })
        let message = "Turnos obtenidos correctamente."

        if (!result.pagination.total) {
            message = scope === "past" ? "Todavía no tienes turnos anteriores." : "No tienes turnos asignados próximamente."
        }

        return res.json({ success: true, message, data: result })
    } catch (error) {
        return respondWithError(res, error, "No se pudieron obtener tus turnos. Inténtalo nuevamente.")
    }
}

const getShift = async (req, res) => {
    try {
        const shift = await shiftsService.getShift(req.auth.userId, Number(req.params.id))

        return res.json({ success: true, message: "Turno obtenido correctamente.", data: shift })
    } catch (error) {
        return respondWithError(res, error, "No se pudo obtener el turno. Inténtalo nuevamente.")
    }
}

const startShift = async (req, res) => {
    try {
        const { vehicleStatus, notes } = req.body
        const shift = await shiftsService.startShift(req.auth.userId, Number(req.params.id), { vehicleStatus, notes })

        return res.json({
            success: true,
            message: `Turno iniciado.${outOfServiceNotice(vehicleStatus)}`,
            data: shift
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo iniciar el turno. Inténtalo nuevamente.")
    }
}

const finishShift = async (req, res) => {
    try {
        const { vehicleStatus, notes } = req.body
        const shift = await shiftsService.finishShift(req.auth.userId, Number(req.params.id), { vehicleStatus, notes })

        return res.json({
            success: true,
            message: `Turno finalizado.${outOfServiceNotice(vehicleStatus)}`,
            data: shift
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo finalizar el turno. Inténtalo nuevamente.")
    }
}

const addJustification = async (req, res) => {
    try {
        const { type, text } = req.body
        const shift = await shiftsService.addJustification(req.auth.userId, Number(req.params.id), { type, text })

        return res.json({
            success: true,
            message: "Justificación registrada. Las horas planificadas y reales se conservan.",
            data: shift
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo registrar la justificación. Inténtalo nuevamente.")
    }
}

const reportIncident = async (req, res) => {
    try {
        const { category, description, vehicleStatus } = req.body
        const incident = await incidentsService.reportIncident(req.auth.userId, { category, description, vehicleStatus })

        return res.status(201).json({
            success: true,
            message: `Incidencia registrada.${outOfServiceNotice(vehicleStatus)}`,
            data: incidentsService.formatIncident(incident)
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo registrar la incidencia. Inténtalo nuevamente.")
    }
}

const listIncidents = async (req, res) => {
    try {
        const result = await incidentsService.listIncidents(
            req.auth.userId,
            parsePagination(req.query, DEFAULT_INCIDENTS_LIMIT)
        )

        return res.json({
            success: true,
            message: result.pagination.total
                ? "Incidencias obtenidas correctamente."
                : "No has registrado incidencias.",
            data: result
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudieron obtener tus incidencias. Inténtalo nuevamente.")
    }
}

module.exports = {
    listShifts,
    getShift,
    startShift,
    finishShift,
    addJustification,
    reportIncident,
    listIncidents
}
