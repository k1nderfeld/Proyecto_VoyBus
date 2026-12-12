const notFound = (req, res) => {
    res.status(404).json({
        success: false,
        message: "La ruta solicitada no existe."
    })
}

const errorHandler = (error, req, res, next) => {
    if (res.headersSent) return next(error)

    if (error.type === "entity.parse.failed") {
        return res.status(400).json({
            success: false,
            message: "El cuerpo de la solicitud no es un JSON válido."
        })
    }

    if (error.type === "entity.too.large") {
        return res.status(413).json({
            success: false,
            message: "La solicitud supera el tamaño permitido."
        })
    }

    console.error(`[Error] ${req.method} ${req.originalUrl}:`, error)

    return res.status(error.status && error.status < 500 ? error.status : 500).json({
        success: false,
        message: "Ocurrió un error inesperado. Inténtalo nuevamente."
    })
}

module.exports = {
    notFound,
    errorHandler
}
