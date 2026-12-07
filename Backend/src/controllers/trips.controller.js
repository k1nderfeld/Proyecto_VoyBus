const tripsService = require("../services/trips.services")
const respondWithError = require("../utils/respondWithError")

const linkVehicle = async (req, res) => {
    try {
        const result = await tripsService.linkVehicle({
            code: req.body.code,
            method: req.body.method,
            guestToken: req.body.guestToken,
            auth: req.auth
        })

        return res.status(result.created ? 201 : 200).json({
            success: true,
            message: result.created
                ? "Te vinculaste al vehículo correctamente."
                : "Ya estabas vinculado a este vehículo.",
            data: {
                ...tripsService.formatLink(result.link, result.trip),
                guestToken: result.guestToken
            }
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo completar la vinculación. Inténtalo nuevamente.")
    }
}

const getActiveLink = async (req, res) => {
    try {
        const link = await tripsService.getActiveLink({
            auth: req.auth,
            guestToken: req.query.guestToken
        })

        return res.json({
            success: true,
            message: link ? "Vinculación activa obtenida correctamente." : "No tienes una vinculación activa.",
            data: link ? tripsService.formatLink(link) : null
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo consultar tu vinculación.")
    }
}

const unlinkVehicle = async (req, res) => {
    try {
        const link = await tripsService.unlink({
            auth: req.auth,
            guestToken: req.query.guestToken
        })

        return res.json({
            success: true,
            message: "Te desvinculaste del vehículo.",
            data: tripsService.formatLink(link)
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo completar la desvinculación.")
    }
}

module.exports = {
    linkVehicle,
    getActiveLink,
    unlinkVehicle
}
