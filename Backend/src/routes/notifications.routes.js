const { Router } = require("express")
const { param } = require("express-validator")
const { buildNotificationHandlers } = require("../controllers/notifications.controller")
const passengerNotificationsService = require("../services/passengerNotifications.services")
const notificationsService = require("../services/notifications.services")
const validateFields = require("../middlewares/validateFields")
const { optionalAuthenticate } = require("../middlewares/authenticate")
const { singleQueryParam, paginationRules } = require("../utils/queryRules")

const router = Router()

const MAX_LIST_LIMIT = 50

const resolvePassenger = (req, res, next) => {
    if (req.auth) {
        if (req.auth.role !== "passenger") {
            return res.status(403).json({
                success: false,
                message: "No tienes permiso para realizar esta acción."
            })
        }

        return next()
    }

    if (!req.query.guestToken) {
        return res.status(401).json({
            success: false,
            message: "Inicia sesión o indica tu vinculación de invitado para ver tus avisos."
        })
    }

    next()
}

const recipientOf = (req) => (req.auth
    ? notificationsService.userRecipient(req.auth.userId)
    : notificationsService.guestRecipient(req.query.guestToken))

const { listNotifications, getUnreadCount, markRead, markAllRead } = buildNotificationHandlers({
    resolveRecipient: recipientOf,
    sync: (req) => passengerNotificationsService.sync(req.auth
        ? { userId: req.auth.userId }
        : { guestToken: req.query.guestToken })
})

const guestTokenQueryRule = singleQueryParam("guestToken")
    .isLength({ max: 64 }).withMessage("La vinculación indicada no es válida.")

const listRules = [
    guestTokenQueryRule,
    singleQueryParam("unread").isIn(["true", "false"]).withMessage("El filtro unread debe ser true o false."),
    ...paginationRules(MAX_LIST_LIMIT)
]

const notificationIdRule = param("id").isInt({ min: 1 }).withMessage("El aviso indicado no es válido.")

router.use(optionalAuthenticate)

router.get("/", listRules, validateFields, resolvePassenger, listNotifications)

router.get("/unread-count", [guestTokenQueryRule], validateFields, resolvePassenger, getUnreadCount)

router.patch("/read-all", [guestTokenQueryRule], validateFields, resolvePassenger, markAllRead)

router.patch("/:id/read", [guestTokenQueryRule, notificationIdRule], validateFields, resolvePassenger, markRead)

module.exports = router
