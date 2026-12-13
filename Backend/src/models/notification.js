const { DataTypes, Model } = require("sequelize")
const db = require("../config/database")

class Notification extends Model {}

Notification.AUDIENCES = ["passenger", "driver", "admin"]

Notification.init({
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },

    recipientKey: {
        type: DataTypes.STRING(80),
        allowNull: false
    },

    audience: {
        type: DataTypes.STRING(20),
        allowNull: false,
        validate: {
            isIn: [Notification.AUDIENCES]
        }
    },

    type: {
        type: DataTypes.STRING(40),
        allowNull: false
    },

    title: {
        type: DataTypes.STRING(120),
        allowNull: false
    },

    message: {
        type: DataTypes.STRING(500),
        allowNull: false
    },

    reference: {
        type: DataTypes.JSON,
        allowNull: true
    },

    dedupeKey: {
        type: DataTypes.STRING(120),
        allowNull: false
    },

    ongoing: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false
    },

    readAt: {
        type: DataTypes.DATE,
        allowNull: true
    },

    readById: {
        type: DataTypes.INTEGER,
        allowNull: true
    }
}, {
    sequelize: db,
    modelName: "Notification",
    tableName: "notifications",
    timestamps: true,
    indexes: [
        { fields: ["recipientKey", "createdAt"] },
        { fields: ["recipientKey", "dedupeKey"] }
    ]
})

module.exports = Notification
