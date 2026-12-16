const driverTripsService = require("../services/driverTrips.services")
const stopAlertsService = require("../services/stopAlerts.services")
const respondWithError = require("../utils/respondWithError")

const getAssignment = async (req, res) => {
    try {
        const assignment = await driverTripsService.getAssignment(req.auth.userId)

        return res.json({
            success: true,
            message: assignment
                ? "Asignación obtenida correctamente."
                : "No tienes turnos asignados próximamente.",
            data: assignment
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo obtener tu asignación. Inténtalo nuevamente.")
    }
}

const getCurrentTrip = async (req, res) => {
    try {
        const trip = await driverTripsService.getCurrentTrip(req.auth.userId)

        return res.json({
            success: true,
            message: trip ? "Viaje en curso obtenido correctamente." : "No tienes un viaje en curso.",
            data: trip
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo consultar tu viaje en curso.")
    }
}

const startTrip = async (req, res) => {
    try {
        const { shiftTripId, latitude, longitude, accuracy, recordedAt } = req.body
        const trip = await driverTripsService.startTrip(req.auth.userId, {
            shiftTripId: Number(shiftTripId),
            location: { latitude, longitude, accuracy, recordedAt }
        })

        return res.status(201).json({
            success: true,
            message: "Viaje iniciado. Tu ubicación se compartirá mientras dure el viaje.",
            data: trip
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo iniciar el viaje. Inténtalo nuevamente.")
    }
}

const recordLocations = async (req, res) => {
    try {
        const result = await driverTripsService.recordLocations(
            req.auth.userId,
            Number(req.params.id),
            req.body.locations
        )

        return res.json({
            success: true,
            message: result.accepted
                ? "Ubicación registrada correctamente."
                : "No se registraron ubicaciones nuevas.",
            data: result
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo registrar la ubicación.")
    }
}

const finishTrip = async (req, res) => {
    try {
        const result = await driverTripsService.finishTrip(req.auth.userId, Number(req.params.id))

        return res.json({
            success: true,
            message: "Viaje finalizado. Se dejó de compartir tu ubicación.",
            data: result
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo finalizar el viaje. Inténtalo nuevamente.")
    }
}

const stopAlertsMessage = (alerts) => {
    if (!alerts) return "No tienes un viaje en curso."
    if (alerts.hasNewAlerts) return "Hay nuevas solicitudes de parada."
    if (alerts.pending.length) return "Paradas solicitadas obtenidas correctamente."
    return "No hay paradas solicitadas por ahora."
}

const getStopAlerts = async (req, res) => {
    try {
        const after = req.query.after != null && req.query.after !== "" ? Number(req.query.after) : null
        const alerts = await stopAlertsService.getStopAlerts(req.auth.userId, { after })

        return res.json({
            success: true,
            message: stopAlertsMessage(alerts),
            data: alerts
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudieron consultar las solicitudes de parada.")
    }
}

module.exports = {
    getAssignment,
    getCurrentTrip,
    startTrip,
    recordLocations,
    finishTrip,
    getStopAlerts
}
