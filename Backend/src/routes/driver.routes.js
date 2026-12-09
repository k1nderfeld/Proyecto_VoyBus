const { Router } = require("express")
const { body, param } = require("express-validator")
const {
    getAssignment,
    getCurrentTrip,
    startTrip,
    recordLocations,
    finishTrip,
    getStopAlerts
} = require("../controllers/driver.controller")
const validateFields = require("../middlewares/validateFields")
const authenticate = require("../middlewares/authenticate")
const authorize = require("../middlewares/authorize")
const { singleQueryParam } = require("../utils/queryRules")
const { operationConfig } = require("../config/operation")

// Rutas del conductor (módulo Conductor, turnos y vehículos). Solo las usan cuentas con rol "driver".
const router = Router()

router.use(authenticate, authorize("driver"))

const isPlainObject = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value)

// Si la coordenada falta, el mensaje lo da una regla aparte; aquí solo se valida su formato.
const coordinateRule = (path, max, label, { requireValue }) => {
    const rule = body(path)

    return (requireValue ? rule : rule.optional({ values: "null" }))
        .isFloat({ min: -max, max }).withMessage(`${label} debe ser un número entre -${max} y ${max}.`)
        .toFloat()
}

// Reglas de una ubicación GPS. "prefix" permite reutilizarlas para cada elemento de una lista.
const locationRules = (prefix = "", { requireCoordinates = true } = {}) => [
    coordinateRule(`${prefix}latitude`, 90, "La latitud", { requireValue: requireCoordinates }),

    coordinateRule(`${prefix}longitude`, 180, "La longitud", { requireValue: requireCoordinates }),

    // Margen de error en metros que informa el GPS del teléfono.
    body(`${prefix}accuracy`)
        .optional({ values: "null" })
        .isFloat({ min: 0 }).withMessage("La precisión de la ubicación debe ser un número mayor o igual a 0.")
        .toFloat(),

    // Hora en que el teléfono obtuvo la ubicación (ISO 8601). Si no se indica, se usa la del servidor.
    body(`${prefix}recordedAt`)
        .optional({ values: "null" })
        .isISO8601().withMessage("La hora de la ubicación no es válida.")
        .toDate()
]

// Sin la ubicación del teléfono no se puede iniciar el viaje (VEH-01).
const locationRequiredRule = body().custom((value) => {
    if (!isPlainObject(value) || value.latitude == null || value.longitude == null) {
        throw new Error("Debes habilitar la ubicación del teléfono para iniciar el viaje.")
    }

    return true
})

const startTripRules = [
    body("shiftTripId")
        .isInt({ min: 1 }).withMessage("Indica el viaje del turno que vas a iniciar."),

    locationRequiredRule,
    ...locationRules("", { requireCoordinates: false })
]

const { maxLocationsPerRequest } = operationConfig

const locationsRules = [
    body("locations")
        .isArray({ min: 1, max: maxLocationsPerRequest })
        .withMessage(`Debes enviar entre 1 y ${maxLocationsPerRequest} ubicaciones.`),

    body("locations.*")
        .custom(isPlainObject).withMessage("Cada ubicación debe indicar latitude y longitude."),

    ...locationRules("locations.*.")
]

const tripIdRule = param("id").isInt({ min: 1 }).withMessage("El viaje indicado no es válido.")

/* ------------------------- Viaje y ubicación GPS (VEH-01) ------------------------- */

router.get("/assignment", getAssignment)

router.get("/trips/current", getCurrentTrip)

router.post("/trips", startTripRules, validateFields, startTrip)

router.post("/trips/:id/locations", [tripIdRule, ...locationsRules], validateFields, recordLocations)

router.post("/trips/:id/finish", [tripIdRule], validateFields, finishTrip)

/* ----------------------- Recepción de alertas de parada (VEH-02) ----------------------- */

// "after" es el cursor de la consulta anterior. Sin él no se marca ninguna solicitud como nueva.
const alertsCursorRule = singleQueryParam("after")
    .isInt({ min: 0 }).withMessage("El cursor de las alertas debe ser un número entero mayor o igual a 0.")

router.get("/trips/current/stop-alerts", [alertsCursorRule], validateFields, getStopAlerts)

module.exports = router
