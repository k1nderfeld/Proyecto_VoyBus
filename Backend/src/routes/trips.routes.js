const { Router } = require("express")
const { body, param } = require("express-validator")
const {
    previewVehicle,
    linkVehicle,
    getActiveLink,
    unlinkVehicle,
    listDestinations,
    getStopRequest,
    getTracking,
    requestStop,
    cancelStopRequest
} = require("../controllers/trips.controller")
const validateFields = require("../middlewares/validateFields")
const { optionalAuthenticate } = require("../middlewares/authenticate")
const TripLink = require("../models/tripLink")
const { singleQueryParam } = require("../utils/queryRules")

const router = Router()

// Se usa en el cuerpo al vincularse y en la ruta al consultar el vehículo antes de confirmar.
const vehicleCodeRule = (field) => field
    .isString().withMessage("El código del vehículo debe ser texto.")
    .bail()
    .trim()
    .notEmpty().withMessage("Ingresa el código del vehículo.")
    .isLength({ max: 10 }).withMessage("El código del vehículo no es válido.")
    .matches(/^[A-Za-z0-9]+$/).withMessage("El código del vehículo solo puede tener letras y números.")
    .customSanitizer((value) => value.toUpperCase())

const codeRule = vehicleCodeRule(body("code"))

const methodRule = body("method")
    .optional()
    .isIn(TripLink.METHODS).withMessage("El método de vinculación no es válido.")

const stopIdRule = body("stopId")
    .custom((value) =>
        (typeof value === "string" || typeof value === "number") &&
        /^\d+$/.test(String(value)) &&
        Number(value) >= 1
    )
    .withMessage("El paradero seleccionado no es válido.")

const guestTokenBodyRule = body("guestToken")
    .optional({ values: "falsy" })
    .isString().withMessage("La vinculación indicada no es válida.")
    .trim()
    .isLength({ max: 64 }).withMessage("La vinculación indicada no es válida.")

const guestTokenQueryRule = singleQueryParam("guestToken")
    .isLength({ max: 64 }).withMessage("La vinculación indicada no es válida.")

// Muestra el vehículo, la línea y el sentido para que el pasajero confirme antes de vincularse (VIA-01).
router.get("/vehicles/:code", [vehicleCodeRule(param("code"))], validateFields, previewVehicle)

router.post("/links", optionalAuthenticate, [codeRule, methodRule, guestTokenBodyRule], validateFields, linkVehicle)

router.get("/links/active", optionalAuthenticate, [guestTokenQueryRule], validateFields, getActiveLink)

router.delete("/links/active", optionalAuthenticate, [guestTokenQueryRule], validateFields, unlinkVehicle)

router.get(
    "/links/active/destinations",
    optionalAuthenticate,
    [guestTokenQueryRule],
    validateFields,
    listDestinations
)

router.get(
    "/links/active/stop-requests",
    optionalAuthenticate,
    [guestTokenQueryRule],
    validateFields,
    getStopRequest
)

router.get(
    "/links/active/tracking",
    optionalAuthenticate,
    [guestTokenQueryRule],
    validateFields,
    getTracking
)

router.post(
    "/links/active/stop-requests",
    optionalAuthenticate,
    [stopIdRule, guestTokenBodyRule],
    validateFields,
    requestStop
)

router.delete(
    "/links/active/stop-requests",
    optionalAuthenticate,
    [guestTokenQueryRule],
    validateFields,
    cancelStopRequest
)

module.exports = router
