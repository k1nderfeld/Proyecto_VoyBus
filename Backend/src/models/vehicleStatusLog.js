const { DataTypes, Model } = require("sequelize")
const db = require("../config/database")
const User = require("./user")
const Vehicle = require("./vehicle")
const Shift = require("./shift")
const Incident = require("./incident")

// Bitácora del estado de los vehículos (VEH-03, ADM-02). Cada informe conserva la fecha, quién lo hizo
// y sus observaciones. Se registra aunque el estado no cambie: el informe al recibir o entregar el
// vehículo es parte del turno.
class VehicleStatusLog extends Model {}

VehicleStatusLog.SOURCES = ["shift_start", "shift_end", "incident", "admin"]

VehicleStatusLog.init({
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },

    vehicleId: {
        type: DataTypes.INTEGER,
        allowNull: false
    },

    status: {
        type: DataTypes.STRING(30),
        allowNull: false,
        validate: {
            isIn: [Vehicle.STATUSES]
        }
    },

    previousStatus: {
        type: DataTypes.STRING(30),
        allowNull: true
    },

    notes: {
        type: DataTypes.STRING(500),
        allowNull: true
    },

    source: {
        type: DataTypes.STRING(20),
        allowNull: false,
        validate: {
            isIn: [VehicleStatusLog.SOURCES]
        }
    },

    reportedById: {
        type: DataTypes.INTEGER,
        allowNull: true
    },

    shiftId: {
        type: DataTypes.INTEGER,
        allowNull: true
    },

    incidentId: {
        type: DataTypes.INTEGER,
        allowNull: true
    }
}, {
    sequelize: db,
    modelName: "VehicleStatusLog",
    tableName: "vehicle_status_logs",
    timestamps: true,
    updatedAt: false,
    indexes: [
        { fields: ["vehicleId", "createdAt"] }
    ]
})

Vehicle.hasMany(VehicleStatusLog, { foreignKey: "vehicleId", as: "statusLogs", onDelete: "RESTRICT" })
VehicleStatusLog.belongsTo(Vehicle, { foreignKey: "vehicleId", as: "vehicle" })
User.hasMany(VehicleStatusLog, { foreignKey: "reportedById", as: "vehicleStatusReports", onDelete: "SET NULL" })
VehicleStatusLog.belongsTo(User, { foreignKey: "reportedById", as: "reportedBy" })
Shift.hasMany(VehicleStatusLog, { foreignKey: "shiftId", as: "vehicleReports", onDelete: "SET NULL" })
VehicleStatusLog.belongsTo(Shift, { foreignKey: "shiftId", as: "shift" })
Incident.hasOne(VehicleStatusLog, { foreignKey: "incidentId", as: "vehicleStatusLog", onDelete: "SET NULL" })
VehicleStatusLog.belongsTo(Incident, { foreignKey: "incidentId", as: "incident" })

module.exports = VehicleStatusLog
