const { Router } = require("express")
const { param } = require("express-validator")
const { buildNotificationHandlers } = require("../controllers/notifications.controller")
const adminNotificationsService = require("../services/adminNotifications.services")
const notificationsService = require("../services/notifications.services")
const validateFields = require("../middlewares/validateFields")
const authenticate = require("../middlewares/authenticate")
const authorize = require("../middlewares/authorize")
const { singleQueryParam, paginationRules } = require("../utils/queryRules")

const router = Router()

router.use(authenticate, authorize("admin"))

const MAX_LIST_LIMIT = 50

const { listNotifications, getUnreadCount, markRead, markAllRead } = buildNotificationHandlers({
    resolveRecipient: () => notificationsService.adminRecipient(),
    sync: () => adminNotificationsService.sync(),
    readerId: (req) => req.auth.userId
})

const listRules = [
    singleQueryParam("unread").isIn(["true", "false"]).withMessage("El filtro unread debe ser true o false."),
    ...paginationRules(MAX_LIST_LIMIT)
]

const notificationIdRule = param("id").isInt({ min: 1 }).withMessage("El aviso indicado no es válido.")

router.get("/", listRules, validateFields, listNotifications)

router.get("/unread-count", getUnreadCount)

router.patch("/read-all", markAllRead)

router.patch("/:id/read", [notificationIdRule], validateFields, markRead)

module.exports = router
