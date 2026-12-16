const { Router } = require("express")
const { param } = require("express-validator")
const { listVehicles, getVehicle, getSummary } = require("../controllers/adminMonitoring.controller")
const validateFields = require("../middlewares/validateFields")
const authenticate = require("../middlewares/authenticate")
const authorize = require("../middlewares/authorize")
const { Vehicle } = require("../models")
const { singleQueryParam } = require("../utils/queryRules")

const router = Router()

router.use(authenticate, authorize("admin"))

const vehicleListRules = [
    singleQueryParam("lineId").isInt({ min: 1 }).withMessage("La línea indicada no es válida."),
    singleQueryParam("vehicleStatus")
        .isIn(Vehicle.STATUSES)
        .withMessage(`El estado del vehículo debe ser uno de: ${Vehicle.STATUSES.join(", ")}.`),
    singleQueryParam("stale").isIn(["true", "false"]).withMessage("El filtro stale debe ser true o false.")
]

const vehicleIdParamRule = param("id").isInt({ min: 1 }).withMessage("El vehículo indicado no es válido.")

router.get("/monitoring/summary", getSummary)

router.get("/monitoring/vehicles", vehicleListRules, validateFields, listVehicles)

router.get("/monitoring/vehicles/:id", [vehicleIdParamRule], validateFields, getVehicle)

module.exports = router
