const tripsService = require("../services/trips.services")
const respondWithError = require("../utils/respondWithError")

const previewVehicle = async (req, res) => {
    try {
        const trip = await tripsService.findActiveTrip(req.params.code)

        return res.json({
            success: true,
            message: "Vehículo en viaje obtenido correctamente.",
            data: tripsService.formatVehiclePreview(trip)
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo consultar el vehículo. Inténtalo nuevamente.")
    }
}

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

const listDestinations = async (req, res) => {
    try {
        const result = await tripsService.listDestinations({
            auth: req.auth,
            guestToken: req.query.guestToken
        })

        return res.json({
            success: true,
            message: result.destinations.length
                ? "Destinos disponibles obtenidos correctamente."
                : "No hay paraderos disponibles para elegir en este viaje.",
            data: result
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudieron cargar los destinos del viaje.")
    }
}

const getStopRequest = async (req, res) => {
    try {
        const request = await tripsService.getStopRequest({
            auth: req.auth,
            guestToken: req.query.guestToken
        })

        return res.json({
            success: true,
            message: request
                ? "Solicitud de parada obtenida correctamente."
                : "No tienes una solicitud de parada pendiente.",
            data: request ? tripsService.formatStopRequest(request) : null
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo consultar tu solicitud de parada.")
    }
}

const getTracking = async (req, res) => {
    try {
        const tracking = await tripsService.getTracking({
            auth: req.auth,
            guestToken: req.query.guestToken
        })

        return res.json({
            success: true,
            message: "Seguimiento de la solicitud obtenido correctamente.",
            data: tracking
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo consultar el seguimiento del viaje.")
    }
}

const requestStop = async (req, res) => {
    try {
        const result = await tripsService.requestStop({
            auth: req.auth,
            guestToken: req.body.guestToken,
            stopId: Number(req.body.stopId)
        })

        return res.status(result.created ? 201 : 200).json({
            success: true,
            message: !result.created
                ? "Ya tenías una solicitud para ese paradero."
                : result.changed
                    ? "Actualizaste tu solicitud de parada."
                    : "Solicitud de parada enviada correctamente.",
            data: tripsService.formatStopRequest(result.request)
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo enviar la solicitud de parada.")
    }
}

const cancelStopRequest = async (req, res) => {
    try {
        const request = await tripsService.cancelStopRequest({
            auth: req.auth,
            guestToken: req.query.guestToken
        })

        return res.json({
            success: true,
            message: "Cancelaste tu solicitud de parada.",
            data: tripsService.formatStopRequest(request)
        })
    } catch (error) {
        return respondWithError(res, error, "No se pudo cancelar la solicitud de parada.")
    }
}

module.exports = {
    previewVehicle,
    linkVehicle,
    getActiveLink,
    unlinkVehicle,
    listDestinations,
    getStopRequest,
    getTracking,
    requestStop,
    cancelStopRequest
}
