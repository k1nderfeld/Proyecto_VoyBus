const { DataTypes, Model } = require("sequelize")
const db = require("../config/database")
const User = require("./user")
const Vehicle = require("./vehicle")
const Shift = require("./shift")
const Trip = require("./trip")

// Incidencia del vehículo o del recorrido informada por el conductor durante su turno (VEH-03).
// Queda abierta hasta que el administrador la revise (ADM-02).
class Incident extends Model {}

Incident.CATEGORIES = ["vehicle", "route"]
Incident.STATUSES = ["open", "resolved"]

Incident.init({
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },

    shiftId: {
        type: DataTypes.INTEGER,
        allowNull: false
    },

    // Viaje en curso al momento de informarla, si había uno.
    tripId: {
        type: DataTypes.INTEGER,
        allowNull: true
    },

    vehicleId: {
        type: DataTypes.INTEGER,
        allowNull: false
    },

    driverId: {
        type: DataTypes.INTEGER,
        allowNull: false
    },

    category: {
        type: DataTypes.STRING(20),
        allowNull: false,
        validate: {
            isIn: [Incident.CATEGORIES]
        }
    },

    description: {
        type: DataTypes.STRING(500),
        allowNull: false
    },

    // Estado del vehículo informado junto con la incidencia, si el conductor lo cambió.
    vehicleStatus: {
        type: DataTypes.STRING(30),
        allowNull: true
    },

    status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: "open",
        validate: {
            isIn: [Incident.STATUSES]
        }
    },

    reportedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
    },

    resolvedAt: {
        type: DataTypes.DATE,
        allowNull: true
    }
}, {
    sequelize: db,
    modelName: "Incident",
    tableName: "incidents",
    timestamps: true,
    indexes: [
        { fields: ["driverId", "reportedAt"] },
        { fields: ["vehicleId", "status"] }
    ]
})

Shift.hasMany(Incident, { foreignKey: "shiftId", as: "incidents", onDelete: "RESTRICT" })
Incident.belongsTo(Shift, { foreignKey: "shiftId", as: "shift" })
Trip.hasMany(Incident, { foreignKey: "tripId", as: "incidents", onDelete: "SET NULL" })
Incident.belongsTo(Trip, { foreignKey: "tripId", as: "trip" })
Vehicle.hasMany(Incident, { foreignKey: "vehicleId", as: "incidents", onDelete: "RESTRICT" })
Incident.belongsTo(Vehicle, { foreignKey: "vehicleId", as: "vehicle" })
User.hasMany(Incident, { foreignKey: "driverId", as: "reportedIncidents", onDelete: "RESTRICT" })
Incident.belongsTo(User, { foreignKey: "driverId", as: "driver" })

module.exports = Incident
