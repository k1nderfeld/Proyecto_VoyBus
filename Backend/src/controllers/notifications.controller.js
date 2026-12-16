const notificationsService = require("../services/notifications.services")
const respondWithError = require("../utils/respondWithError")
const { parsePagination } = require("../utils/pagination")

const DEFAULT_LIMIT = 20

const buildNotificationHandlers = ({ resolveRecipient, sync, readerId = () => null }) => {
    const listNotifications = async (req, res) => {
        try {
            const recipientKey = await sync(req)
            const result = await notificationsService.list(recipientKey, {
                unreadOnly: req.query.unread === "true",
                ...parsePagination(req.query, DEFAULT_LIMIT)
            })

            return res.json({
                success: true,
                message: result.pagination.total ? "Avisos obtenidos correctamente." : "No tienes avisos por ahora.",
                data: result
            })
        } catch (error) {
            return respondWithError(res, error, "No se pudieron cargar los avisos. Inténtalo nuevamente.")
        }
    }

    const getUnreadCount = async (req, res) => {
        try {
            const recipientKey = await sync(req)
            const unreadCount = await notificationsService.countUnread(recipientKey)

            return res.json({ success: true, message: "Avisos sin leer obtenidos correctamente.", data: { unreadCount } })
        } catch (error) {
            return respondWithError(res, error, "No se pudieron consultar los avisos sin leer.")
        }
    }

    const markRead = async (req, res) => {
        try {
            const notification = await notificationsService.markRead(
                resolveRecipient(req),
                Number(req.params.id),
                readerId(req)
            )

            return res.json({ success: true, message: "Aviso marcado como leído.", data: notification })
        } catch (error) {
            return respondWithError(res, error, "No se pudo marcar el aviso como leído.")
        }
    }

    const markAllRead = async (req, res) => {
        try {
            const result = await notificationsService.markAllRead(resolveRecipient(req), readerId(req))

            return res.json({ success: true, message: "Avisos marcados como leídos.", data: result })
        } catch (error) {
            return respondWithError(res, error, "No se pudieron marcar los avisos como leídos.")
        }
    }

    return { listNotifications, getUnreadCount, markRead, markAllRead }
}

module.exports = {
    buildNotificationHandlers
}
