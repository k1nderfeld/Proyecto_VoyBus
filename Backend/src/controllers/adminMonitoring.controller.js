const adminMonitoringService = require("../services/adminMonitoring.services")
const respondWithError = require("../utils/respondWithError")

const listVehicles = async (req, res) => {
    try {
        const result = await adminMonitoringService.listVehicles({
            lineId: req.query.lineId ? Number(req.query.lineId) : null,
            vehicleStatus: req.query.vehicleStatus,
            staleOnly: req.query.stale === "true"
        })

        return res.json({
            success: true,
            message: result.total
                ? "Vehículos en circulación obtenidos correctamente."
                : "No hay vehículos en circulación por ahora.",
            data: result
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudieron cargar los vehículos en circulación. Inténtalo nuevamente.")
    }
}

const getVehicle = async (req, res) => {
    try {
        const result = await adminMonitoringService.getVehicle(Number(req.params.id))

        return res.json({
            success: true,
            message: result.inCirculation
                ? "Estado del vehículo obtenido correctamente."
                : "El vehículo no está en circulación en este momento.",
            data: result
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo cargar el estado del vehículo. Inténtalo nuevamente.")
    }
}

const getSummary = async (req, res) => {
    try {
        const summary = await adminMonitoringService.getSummary()

        return res.json({ success: true, message: "Estado de la operación obtenido correctamente.", data: summary })
    } catch (error) {
        return respondWithError(res, error, "No se pudo cargar el estado de la operación. Inténtalo nuevamente.")
    }
}

module.exports = {
    listVehicles,
    getVehicle,
    getSummary
}
