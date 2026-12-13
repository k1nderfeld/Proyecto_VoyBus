const { Router } = require("express")
const { body, param } = require("express-validator")
const {
    listDrivers,
    getDriver,
    createDriver,
    updateDriver,
    enableDriver,
    disableDriver,
    listVehicles,
    getVehicle,
    createVehicle,
    updateVehicle,
    enableVehicle,
    disableVehicle,
    updateVehicleStatus,
    listVehicleStatusHistory,
    listObservations,
    listIncidents,
    updateIncidentStatus
} = require("../controllers/adminFleet.controller")
const validateFields = require("../middlewares/validateFields")
const authenticate = require("../middlewares/authenticate")
const authorize = require("../middlewares/authorize")
const { Vehicle, VehicleStatusLog, Incident } = require("../models")
const { singleQueryParam, paginationRules, searchRule } = require("../utils/queryRules")

const router = Router()

router.use(authenticate, authorize("admin"))

const MAX_LIST_LIMIT = 50
const MAX_SEARCH_LENGTH = 50
const MAX_TEXT_LENGTH = 500
const MAX_CAPACITY = 300
const DRIVER_STATUSES = ["active", "disabled"]
const DRIVER_FIELDS = ["name", "driverCode", "email", "phone", "status"]
const VEHICLE_FIELDS = ["code", "plate", "capacity", "enabled"]
const DRIVER_CODE_PATTERN = /^[A-Za-z0-9.-]{3,20}$/
// Mismo formato que acepta la vinculación del pasajero (VIA-01): el código se escribe o se lee del QR.
const VEHICLE_CODE_PATTERN = /^[A-Za-z0-9]{1,10}$/
const PLATE_PATTERN = /^[A-Z0-9]{4,8}$/
const PHONE_PATTERN = /^\+?[1-9]\d{7,14}$/

const isPlainObject = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value)

const idParamRule = (label) => param("id").isInt({ min: 1 }).withMessage(`${label} no es válido.`)

const driverIdParamRule = idParamRule("El conductor indicado")
const vehicleIdParamRule = idParamRule("El vehículo indicado")
const incidentIdParamRule = idParamRule("La incidencia indicada")

const idQueryRule = (field, label) =>
    singleQueryParam(field).isInt({ min: 1 }).withMessage(`${label} no es válido.`)

const listQueryRule = (field, values, label) =>
    singleQueryParam(field)
        .isIn(values)
        .withMessage(`${label} debe ser uno de: ${values.join(", ")}.`)

const allowedFieldsRule = (fields) => body().custom((value) => {
    if (!isPlainObject(value) || !Object.keys(value).length) {
        throw new Error("Debes indicar al menos un campo para actualizar.")
    }

    const unknownFields = Object.keys(value).filter((field) => !fields.includes(field))

    if (unknownFields.length) {
        throw new Error(`Campos no permitidos: ${unknownFields.join(", ")}.`)
    }

    return true
})

const optionalRule = (field, optional) => (optional ? body(field).optional() : body(field))

const driverNameRule = ({ optional = false } = {}) =>
    optionalRule("name", optional)
        .isString().withMessage("El nombre debe ser texto.")
        .bail()
        .trim()
        .isLength({ min: 2, max: 80 }).withMessage("El nombre debe tener entre 2 y 80 caracteres.")

const driverCodeRule = ({ optional = false } = {}) =>
    optionalRule("driverCode", optional)
        .isString().withMessage("El identificador del conductor debe ser texto.")
        .bail()
        .trim()
        .matches(DRIVER_CODE_PATTERN)
        .withMessage("El identificador del conductor debe tener entre 3 y 20 letras, números, puntos o guiones.")

const emailRule = () =>
    body("email")
        .optional({ values: "falsy" })
        .isString().withMessage("El correo electrónico debe ser texto.")
        .bail()
        .trim()
        .isEmail().withMessage("El correo electrónico no es válido.")
        .bail()
        .normalizeEmail()
        .isLength({ max: 120 }).withMessage("El correo electrónico supera los 120 caracteres.")

const phoneRule = () =>
    body("phone")
        .optional({ values: "falsy" })
        .isString().withMessage("El teléfono debe ser texto.")
        .bail()
        .trim()
        .matches(PHONE_PATTERN).withMessage("El teléfono debe incluir entre 8 y 15 dígitos y puede iniciar con +.")

const contactRequiredRule = body("email")
    .custom((value, { req }) => Boolean(value || req.body.phone))
    .withMessage("Debes indicar un correo electrónico o un teléfono.")

const passwordRule = body("password")
    .isString().withMessage("La contraseña debe ser texto.")
    .bail()
    .isLength({ min: 8, max: 15 }).withMessage("La contraseña debe tener entre 8 y 15 caracteres.")
    .matches(/[A-Z]/).withMessage("La contraseña debe incluir al menos una mayúscula.")
    .matches(/[a-z]/).withMessage("La contraseña debe incluir al menos una minúscula.")
    .matches(/\d/).withMessage("La contraseña debe incluir al menos un número.")
    .matches(/[^A-Za-z0-9]/).withMessage("La contraseña debe incluir al menos un símbolo.")

const driverStatusBodyRule = body("status")
    .optional()
    .isIn(DRIVER_STATUSES)
    .withMessage(`El estado de la cuenta debe ser uno de: ${DRIVER_STATUSES.join(", ")}.`)

const vehicleCodeRule = ({ optional = false } = {}) =>
    optionalRule("code", optional)
        .isString().withMessage("El identificador del vehículo debe ser texto.")
        .bail()
        .trim()
        .matches(VEHICLE_CODE_PATTERN)
        .withMessage("El identificador del vehículo debe tener entre 1 y 10 letras o números, sin espacios ni guiones.")

const plateRule = ({ optional = false } = {}) =>
    optionalRule("plate", optional)
        .isString().withMessage("La patente debe ser texto.")
        .bail()
        .custom((plate) => PLATE_PATTERN.test(plate.replace(/[\s.-]/g, "").toUpperCase()))
        .withMessage("La patente debe tener entre 4 y 8 letras o números.")

const capacityRule = ({ optional = false } = {}) =>
    optionalRule("capacity", optional)
        .isInt({ min: 1, max: MAX_CAPACITY })
        .withMessage(`La capacidad debe ser un número entero entre 1 y ${MAX_CAPACITY}.`)
        .toInt()

const enabledRule = body("enabled")
    .optional()
    .custom((value) => typeof value === "boolean")
    .withMessage("El campo enabled debe ser true o false.")

const vehicleStatusRule = ({ optional = false } = {}) =>
    optionalRule("status", optional)
        .isIn(Vehicle.STATUSES)
        .withMessage(`El estado del vehículo debe ser uno de: ${Vehicle.STATUSES.join(", ")}.`)

const reasonRule = body("reason")
    .isString().withMessage("El motivo debe ser texto.")
    .bail()
    .trim()
    .isLength({ min: 5, max: MAX_TEXT_LENGTH })
    .withMessage(`El motivo debe tener entre 5 y ${MAX_TEXT_LENGTH} caracteres.`)

const driverListRules = [
    searchRule(MAX_SEARCH_LENGTH),
    listQueryRule("status", ["pending", ...DRIVER_STATUSES], "El estado de la cuenta"),
    ...paginationRules(MAX_LIST_LIMIT)
]

const driverCreateRules = [
    driverNameRule(),
    driverCodeRule(),
    contactRequiredRule,
    emailRule(),
    phoneRule(),
    passwordRule,
    driverStatusBodyRule
]

const driverUpdateRules = [
    allowedFieldsRule(DRIVER_FIELDS),
    driverNameRule({ optional: true }),
    driverCodeRule({ optional: true }),
    emailRule(),
    phoneRule(),
    driverStatusBodyRule
]

const vehicleListRules = [
    searchRule(MAX_SEARCH_LENGTH),
    listQueryRule("status", Vehicle.STATUSES, "El estado del vehículo"),
    listQueryRule("enabled", ["true", "false"], "El filtro enabled"),
    ...paginationRules(MAX_LIST_LIMIT)
]

const vehicleCreateRules = [
    vehicleCodeRule(),
    plateRule(),
    capacityRule(),
    vehicleStatusRule({ optional: true }),
    enabledRule
]

const vehicleUpdateRules = [
    allowedFieldsRule(VEHICLE_FIELDS),
    vehicleCodeRule({ optional: true }),
    plateRule({ optional: true }),
    capacityRule({ optional: true }),
    enabledRule
]

const vehicleStatusRules = [
    vehicleStatusRule(),
    reasonRule
]

const statusHistoryRules = [
    listQueryRule("source", VehicleStatusLog.SOURCES, "El origen"),
    ...paginationRules(MAX_LIST_LIMIT)
]

const observationListRules = [
    idQueryRule("vehicleId", "El vehículo indicado"),
    idQueryRule("driverId", "El conductor indicado"),
    ...paginationRules(MAX_LIST_LIMIT)
]

const incidentListRules = [
    idQueryRule("vehicleId", "El vehículo indicado"),
    idQueryRule("driverId", "El conductor indicado"),
    listQueryRule("category", Incident.CATEGORIES, "La categoría"),
    listQueryRule("status", Incident.STATUSES, "El estado de la incidencia"),
    ...paginationRules(MAX_LIST_LIMIT)
]

const incidentStatusRule = body("status")
    .isIn(Incident.STATUSES)
    .withMessage(`El estado de la incidencia debe ser uno de: ${Incident.STATUSES.join(", ")}.`)

router.get("/drivers", driverListRules, validateFields, listDrivers)

router.post("/drivers", driverCreateRules, validateFields, createDriver)

router.get("/drivers/:id", [driverIdParamRule], validateFields, getDriver)

router.patch("/drivers/:id", [driverIdParamRule, ...driverUpdateRules], validateFields, updateDriver)

router.post("/drivers/:id/enable", [driverIdParamRule], validateFields, enableDriver)

router.post("/drivers/:id/disable", [driverIdParamRule], validateFields, disableDriver)

router.get("/vehicles", vehicleListRules, validateFields, listVehicles)

router.post("/vehicles", vehicleCreateRules, validateFields, createVehicle)

router.get("/vehicles/:id", [vehicleIdParamRule], validateFields, getVehicle)

router.patch("/vehicles/:id", [vehicleIdParamRule, ...vehicleUpdateRules], validateFields, updateVehicle)

router.post("/vehicles/:id/enable", [vehicleIdParamRule], validateFields, enableVehicle)

router.post("/vehicles/:id/disable", [vehicleIdParamRule], validateFields, disableVehicle)

router.put("/vehicles/:id/status", [vehicleIdParamRule, ...vehicleStatusRules], validateFields, updateVehicleStatus)

router.get("/vehicles/:id/status-history", [vehicleIdParamRule, ...statusHistoryRules], validateFields, listVehicleStatusHistory)

router.get("/observations", observationListRules, validateFields, listObservations)

router.get("/incidents", incidentListRules, validateFields, listIncidents)

router.patch("/incidents/:id", [incidentIdParamRule, incidentStatusRule], validateFields, updateIncidentStatus)

module.exports = router
