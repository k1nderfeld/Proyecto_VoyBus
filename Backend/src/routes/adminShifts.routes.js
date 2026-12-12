const { Router } = require("express")
const { body, param } = require("express-validator")
const {
    listShifts,
    getShift,
    createShift,
    updateShift,
    deleteShift,
    getSettings,
    updateSettings
} = require("../controllers/adminShifts.controller")
const validateFields = require("../middlewares/validateFields")
const authenticate = require("../middlewares/authenticate")
const authorize = require("../middlewares/authorize")
const { Shift } = require("../models")
const { singleQueryParam, paginationRules } = require("../utils/queryRules")

const router = Router()

router.use(authenticate, authorize("admin"))

const MAX_LIST_LIMIT = 50
const MAX_TRIPS_PER_SHIFT = 30
const MAX_TOLERANCE_MINUTES = 120
const SHIFT_FIELDS = ["driverId", "vehicleId", "plannedStartAt", "plannedEndAt", "trips"]

const isPlainObject = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value)

const shiftIdParamRule = param("id").isInt({ min: 1 }).withMessage("El turno indicado no es válido.")

const optionalRule = (field, optional) => (optional ? body(field).optional() : body(field))

const idBodyRule = (field, label, { optional = false } = {}) =>
    optionalRule(field, optional)
        .isInt({ min: 1 }).withMessage(`${label} no es válido.`)
        .toInt()

const dateBodyRule = (field, label, { optional = false } = {}) =>
    optionalRule(field, optional)
        .isISO8601({ strict: true }).withMessage(`${label} debe ser una fecha y hora válida (ISO 8601).`)

const tripsRules = ({ optional = false } = {}) => [
    optionalRule("trips", optional)
        .isArray({ min: 1, max: MAX_TRIPS_PER_SHIFT })
        .withMessage(`Indica entre 1 y ${MAX_TRIPS_PER_SHIFT} viajes en el orden en que se realizarán.`),

    body("trips.*")
        .custom(isPlainObject)
        .withMessage("Cada viaje debe indicar routeId y plannedStartAt."),

    body("trips.*.routeId")
        .isInt({ min: 1 }).withMessage("Cada viaje debe indicar un recorrido válido.")
        .toInt(),

    body("trips.*.plannedStartAt")
        .isISO8601({ strict: true }).withMessage("La hora de inicio de cada viaje debe ser una fecha y hora válida."),

    body("trips.*.plannedEndAt")
        .optional({ values: "null" })
        .isISO8601({ strict: true }).withMessage("La hora de término de cada viaje debe ser una fecha y hora válida.")
]

const shiftScheduleRule = body("plannedEndAt").custom((end, { req }) => {
    const start = req.body.plannedStartAt

    if (!start || !end) return true

    if (new Date(end) <= new Date(start)) {
        throw new Error("El término del turno debe ser posterior a su inicio.")
    }

    return true
})

const allowedFieldsRule = body().custom((value) => {
    if (!isPlainObject(value) || !Object.keys(value).length) {
        throw new Error("Debes indicar al menos un campo para actualizar.")
    }

    const unknownFields = Object.keys(value).filter((field) => !SHIFT_FIELDS.includes(field))

    if (unknownFields.length) {
        throw new Error(`Campos no permitidos: ${unknownFields.join(", ")}.`)
    }

    return true
})

const shiftListRules = [
    singleQueryParam("driverId").isInt({ min: 1 }).withMessage("El conductor indicado no es válido."),
    singleQueryParam("vehicleId").isInt({ min: 1 }).withMessage("El vehículo indicado no es válido."),
    singleQueryParam("status")
        .isIn(Shift.STATUSES)
        .withMessage(`El estado del turno debe ser uno de: ${Shift.STATUSES.join(", ")}.`),
    singleQueryParam("from").isISO8601().withMessage("La fecha inicial no es válida."),
    singleQueryParam("to").isISO8601().withMessage("La fecha final no es válida."),
    ...paginationRules(MAX_LIST_LIMIT)
]

const shiftCreateRules = [
    idBodyRule("driverId", "El conductor indicado"),
    idBodyRule("vehicleId", "El vehículo indicado"),
    dateBodyRule("plannedStartAt", "El inicio del turno"),
    dateBodyRule("plannedEndAt", "El término del turno"),
    shiftScheduleRule,
    ...tripsRules()
]

const shiftUpdateRules = [
    allowedFieldsRule,
    idBodyRule("driverId", "El conductor indicado", { optional: true }),
    idBodyRule("vehicleId", "El vehículo indicado", { optional: true }),
    dateBodyRule("plannedStartAt", "El inicio del turno", { optional: true }),
    dateBodyRule("plannedEndAt", "El término del turno", { optional: true }),
    shiftScheduleRule,
    ...tripsRules({ optional: true })
]

const settingsRules = [
    body("delayToleranceMinutes")
        .isInt({ min: 0, max: MAX_TOLERANCE_MINUTES })
        .withMessage(`El margen de tolerancia debe ser un número entero entre 0 y ${MAX_TOLERANCE_MINUTES} minutos.`)
        .toInt()
]

router.get("/shifts", shiftListRules, validateFields, listShifts)

router.post("/shifts", shiftCreateRules, validateFields, createShift)

router.get("/shifts/:id", [shiftIdParamRule], validateFields, getShift)

router.patch("/shifts/:id", [shiftIdParamRule, ...shiftUpdateRules], validateFields, updateShift)

router.delete("/shifts/:id", [shiftIdParamRule], validateFields, deleteShift)

router.get("/settings/operation", getSettings)

router.put("/settings/operation", settingsRules, validateFields, updateSettings)

module.exports = router
