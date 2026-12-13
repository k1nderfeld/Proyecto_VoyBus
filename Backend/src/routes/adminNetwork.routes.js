const { Router } = require("express")
const { body, param } = require("express-validator")
const {
    listLines,
    getLine,
    createLine,
    updateLine,
    deactivateLine,
    listRoutes,
    getRoute,
    createRoute,
    updateRoute,
    deactivateRoute,
    replaceRouteStops,
    replaceRouteSchedules,
    listStops,
    getStop,
    createStop,
    updateStop,
    deactivateStop
} = require("../controllers/adminNetwork.controller")
const validateFields = require("../middlewares/validateFields")
const authenticate = require("../middlewares/authenticate")
const authorize = require("../middlewares/authorize")
const { Line, Route, Stop } = require("../models")
const { singleQueryParam, paginationRules, searchRule } = require("../utils/queryRules")

const router = Router()

router.use(authenticate, authorize("admin"))

const MAX_LIST_LIMIT = 50
const MAX_SEARCH_LENGTH = 50
const MAX_STOPS_PER_ROUTE = 100
const MAX_SCHEDULES_PER_ROUTE = 20
const CODE_PATTERN = /^[A-Za-z0-9-]+$/
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/
const COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/

const lineIdParamRule = param("id").isInt({ min: 1 }).withMessage("La línea indicada no es válida.")
const routeIdParamRule = param("id").isInt({ min: 1 }).withMessage("El recorrido indicado no es válido.")
const stopIdParamRule = param("id").isInt({ min: 1 }).withMessage("El paradero indicado no es válido.")

const statusQueryRule = (values) =>
    singleQueryParam("status")
        .isIn(values)
        .withMessage(`El estado debe ser uno de: ${values.join(", ")}.`)

const codeRule = (label, { optional = false } = {}) => {
    const rule = body("code")

    return (optional ? rule.optional() : rule)
        .isString().withMessage(`${label} debe ser texto.`)
        .bail()
        .trim()
        .isLength({ min: 1, max: 10 }).withMessage(`${label} debe tener entre 1 y 10 caracteres.`)
        .bail()
        .matches(CODE_PATTERN).withMessage(`${label} solo puede tener letras, números y guiones.`)
}

const nameRule = (label, { optional = false } = {}) => {
    const rule = body("name")

    return (optional ? rule.optional() : rule)
        .isString().withMessage(`${label} debe ser texto.`)
        .bail()
        .trim()
        .isLength({ min: 2, max: 80 }).withMessage(`${label} debe tener entre 2 y 80 caracteres.`)
}

const colorRule = ({ optional = false } = {}) => {
    const rule = body("color")

    return (optional ? rule.optional() : rule)
        .isString().withMessage("El color debe ser texto.")
        .bail()
        .matches(COLOR_PATTERN).withMessage("El color debe tener el formato #RRGGBB.")
}

const statusBodyRule = (values, { optional = true } = {}) => {
    const rule = body("status")

    return (optional ? rule.optional() : rule)
        .isIn(values)
        .withMessage(`El estado debe ser uno de: ${values.join(", ")}.`)
}

const coordinateRule = (field, max, label, { optional = false } = {}) => {
    const rule = body(field)

    return (optional ? rule.optional() : rule)
        .isFloat({ min: -max, max }).withMessage(`${label} debe ser un número entre -${max} y ${max}.`)
        .toFloat()
}

const directionRule = ({ optional = false } = {}) => {
    const rule = body("direction")

    return (optional ? rule.optional() : rule)
        .isIn(Route.DIRECTIONS)
        .withMessage(`El sentido debe ser ${Route.DIRECTIONS.join(" o ")}.`)
}

const stopIdsRule = ({ optional = false } = {}) => {
    const rule = body("stopIds")

    return (optional ? rule.optional() : rule)
        .isArray({ min: 1, max: MAX_STOPS_PER_ROUTE })
        .withMessage(`Indica entre 1 y ${MAX_STOPS_PER_ROUTE} paraderos en orden.`)
        .bail()
        .custom((stopIds) => stopIds.every((stopId) => Number.isInteger(Number(stopId)) && Number(stopId) >= 1))
        .withMessage("Cada paradero debe ser un identificador válido.")
        .bail()
        .custom((stopIds) => new Set(stopIds.map(Number)).size === stopIds.length)
        .withMessage("No repitas un paradero en el recorrido.")
        .customSanitizer((stopIds) => stopIds.map(Number))
}

const scheduleRules = ({ optional = false } = {}) => {
    const rule = body("schedules")

    return [
        (optional ? rule.optional() : rule)
            .isArray({ max: MAX_SCHEDULES_PER_ROUTE })
            .withMessage(`Los horarios deben ser una lista de hasta ${MAX_SCHEDULES_PER_ROUTE} tramos.`),

        body("schedules.*")
            .custom((schedule) => schedule !== null && typeof schedule === "object" && !Array.isArray(schedule))
            .withMessage("Cada horario debe indicar days, startTime y endTime."),

        body("schedules.*.days")
            .isArray({ min: 1, max: 7 })
            .withMessage("Los días deben ser una lista de 1 a 7 números (1 = lunes, 7 = domingo).")
            .bail()
            .custom((days) => days.every((day) => Number.isInteger(Number(day)) && Number(day) >= 1 && Number(day) <= 7))
            .withMessage("Cada día debe ser un número entre 1 y 7.")
            .bail()
            .custom((days) => new Set(days.map(Number)).size === days.length)
            .withMessage("No repitas días en un horario.")
            .customSanitizer((days) => [...new Set(days.map(Number))].sort((a, b) => a - b)),

        body("schedules.*.startTime")
            .matches(TIME_PATTERN).withMessage("La hora de inicio debe tener el formato HH:MM."),

        body("schedules.*.endTime")
            .matches(TIME_PATTERN).withMessage("La hora de término debe tener el formato HH:MM.")
    ]
}

const lineListRules = [
    searchRule(MAX_SEARCH_LENGTH),
    statusQueryRule(Line.STATUSES),
    ...paginationRules(MAX_LIST_LIMIT)
]

const lineCreateRules = [
    codeRule("El código de la línea"),
    nameRule("El nombre de la línea"),
    colorRule(),
    statusBodyRule(Line.STATUSES)
]

const lineUpdateRules = [
    codeRule("El código de la línea", { optional: true }),
    nameRule("El nombre de la línea", { optional: true }),
    colorRule({ optional: true }),
    statusBodyRule(Line.STATUSES)
]

const routeListRules = [
    singleQueryParam("lineId").isInt({ min: 1 }).withMessage("La línea indicada no es válida."),
    statusQueryRule(Route.STATUSES),
    searchRule(MAX_SEARCH_LENGTH),
    ...paginationRules(MAX_LIST_LIMIT)
]

const routeCreateRules = [
    body("lineId").isInt({ min: 1 }).withMessage("La línea indicada no es válida.").toInt(),
    nameRule("El nombre del recorrido"),
    directionRule(),
    statusBodyRule(Route.STATUSES),
    stopIdsRule({ optional: true }),
    ...scheduleRules({ optional: true })
]

const routeUpdateRules = [
    nameRule("El nombre del recorrido", { optional: true }),
    directionRule({ optional: true }),
    statusBodyRule(Route.STATUSES)
]

const stopListRules = [
    searchRule(MAX_SEARCH_LENGTH),
    statusQueryRule(Stop.STATUSES),
    ...paginationRules(MAX_LIST_LIMIT)
]

const stopCreateRules = [
    codeRule("El código del paradero"),
    nameRule("El nombre del paradero"),
    coordinateRule("latitude", 90, "La latitud"),
    coordinateRule("longitude", 180, "La longitud"),
    statusBodyRule(Stop.STATUSES)
]

const stopUpdateRules = [
    codeRule("El código del paradero", { optional: true }),
    nameRule("El nombre del paradero", { optional: true }),
    coordinateRule("latitude", 90, "La latitud", { optional: true }),
    coordinateRule("longitude", 180, "La longitud", { optional: true }),
    statusBodyRule(Stop.STATUSES)
]

router.get("/lines", lineListRules, validateFields, listLines)

router.post("/lines", lineCreateRules, validateFields, createLine)

router.get("/lines/:id", [lineIdParamRule], validateFields, getLine)

router.patch("/lines/:id", [lineIdParamRule, ...lineUpdateRules], validateFields, updateLine)

router.delete("/lines/:id", [lineIdParamRule], validateFields, deactivateLine)

router.get("/routes", routeListRules, validateFields, listRoutes)

router.post("/routes", routeCreateRules, validateFields, createRoute)

router.get("/routes/:id", [routeIdParamRule], validateFields, getRoute)

router.patch("/routes/:id", [routeIdParamRule, ...routeUpdateRules], validateFields, updateRoute)

router.delete("/routes/:id", [routeIdParamRule], validateFields, deactivateRoute)

router.put("/routes/:id/stops", [routeIdParamRule, stopIdsRule()], validateFields, replaceRouteStops)

router.put("/routes/:id/schedules", [routeIdParamRule, ...scheduleRules()], validateFields, replaceRouteSchedules)

router.get("/stops", stopListRules, validateFields, listStops)

router.post("/stops", stopCreateRules, validateFields, createStop)

router.get("/stops/:id", [stopIdParamRule], validateFields, getStop)

router.patch("/stops/:id", [stopIdParamRule, ...stopUpdateRules], validateFields, updateStop)

router.delete("/stops/:id", [stopIdParamRule], validateFields, deactivateStop)

module.exports = router
