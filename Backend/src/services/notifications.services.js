const { Op } = require("sequelize")
const { Notification } = require("../models")
const HttpError = require("../utils/HttpError")
const { paginationOffset, buildPagination } = require("../utils/pagination")

const MAX_MESSAGE_LENGTH = 500
const MINUTE_MS = 60000

const truncate = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

class NotificationsService {
    userRecipient(userId) {
        return `user:${userId}`
    }

    guestRecipient(guestToken) {
        return `guest:${guestToken}`
    }

    adminRecipient() {
        return "admin"
    }

    async notify({ recipientKey, audience, type, title, message, reference = null, dedupeKey, ongoing = false, cooldownMinutes = 0 }) {
        const where = { recipientKey, dedupeKey }

        if (ongoing) where.ongoing = true

        if (await Notification.findOne({ where })) return null

        if (cooldownMinutes > 0) {
            const recent = await Notification.findOne({
                where: {
                    recipientKey,
                    dedupeKey,
                    createdAt: { [Op.gte]: new Date(Date.now() - cooldownMinutes * MINUTE_MS) }
                }
            })

            if (recent) return null
        }

        return Notification.create({
            recipientKey,
            audience,
            type,
            title,
            message: truncate(message, MAX_MESSAGE_LENGTH),
            reference,
            dedupeKey,
            ongoing
        })
    }

    async endOngoing(recipientKey, dedupePrefix, activeKeys = []) {
        const where = {
            recipientKey,
            ongoing: true,
            dedupeKey: { [Op.startsWith]: dedupePrefix }
        }

        if (activeKeys.length) where.dedupeKey[Op.notIn] = activeKeys

        await Notification.update({ ongoing: false }, { where })
    }

    async list(recipientKey, { unreadOnly, page, limit }) {
        const where = { recipientKey }

        if (unreadOnly) where.readAt = null

        const [{ rows, count }, unreadCount] = await Promise.all([
            Notification.findAndCountAll({
                where,
                order: [["createdAt", "DESC"], ["id", "DESC"]],
                limit,
                offset: paginationOffset({ page, limit })
            }),
            this.countUnread(recipientKey)
        ])

        return {
            items: rows.map((notification) => this.format(notification)),
            pagination: buildPagination({ page, limit }, count),
            unreadCount
        }
    }

    countUnread(recipientKey) {
        return Notification.count({ where: { recipientKey, readAt: null } })
    }

    async markRead(recipientKey, notificationId, readerId = null) {
        const notification = await Notification.findOne({ where: { id: notificationId, recipientKey } })

        if (!notification) {
            throw new HttpError(404, "No encontramos ese aviso.")
        }

        if (!notification.readAt) {
            await notification.update({ readAt: new Date(), readById: readerId })
        }

        return this.format(notification)
    }

    async markAllRead(recipientKey, readerId = null) {
        const [updated] = await Notification.update(
            { readAt: new Date(), readById: readerId },
            { where: { recipientKey, readAt: null } }
        )

        return { updated }
    }

    format(notification) {
        return {
            id: notification.id,
            type: notification.type,
            title: notification.title,
            message: notification.message,
            reference: notification.reference ?? null,
            ongoing: notification.ongoing,
            read: Boolean(notification.readAt),
            readAt: notification.readAt,
            createdAt: notification.createdAt
        }
    }
}

module.exports = new NotificationsService()
