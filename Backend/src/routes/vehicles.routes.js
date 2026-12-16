const { Router } = require("express")
const { listVehicles } = require("../controllers/vehicles.controller")
const validateFields = require("../middlewares/validateFields")
const { singleQueryParam } = require("../utils/queryRules")

const router = Router()

const lineIdRule = singleQueryParam("lineId")
    .isInt({ min: 1 })
    .withMessage("La línea indicada no es válida.")

router.get("/", [lineIdRule], validateFields, listVehicles)

module.exports = router
