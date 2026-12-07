const vehiclesService = require("../services/vehicles.services")
const respondWithError = require("../utils/respondWithError")

const listVehicles = async (req, res) => {
    try {
        const lineId = req.query.lineId ? Number(req.query.lineId) : null
        const result = await vehiclesService.listVehicles({ lineId })

        let message = "Vehículos obtenidos correctamente."

        if (!result.total) {
            message = lineId
                ? "No hay vehículos con viaje activo en esa línea."
                : "No hay vehículos con viaje activo por ahora."
        }

        return res.json({
            success: true,
            message,
            data: result
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudieron cargar los vehículos. Inténtalo nuevamente.")
    }
}

module.exports = {
    listVehicles
}
