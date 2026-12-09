const { DataTypes, Model } = require("sequelize")
const db = require("../config/database")
const User = require("./user")
const Vehicle = require("./vehicle")

// Turno de un conductor (ADM-03, VEH-03): conductor y vehículo asignados, con su horario planificado.
// Lo crea el administrador. Mientras ese módulo no exista, los turnos se cargan con el seed.
class Shift extends Model {}

Shift.STATUSES = ["planned", "in_progress", "finished"]

Shift.init({
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },

    driverId: {
        type: DataTypes.INTEGER,
        allowNull: false
    },

    vehicleId: {
        type: DataTypes.INTEGER,
        allowNull: false
    },

    plannedStartAt: {
        type: DataTypes.DATE,
        allowNull: false
    },

    plannedEndAt: {
        type: DataTypes.DATE,
        allowNull: false
    },

    status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: "planned",
        validate: {
            isIn: [Shift.STATUSES]
        }
    }
}, {
    sequelize: db,
    modelName: "Shift",
    tableName: "shifts",
    timestamps: true,
    indexes: [
        { fields: ["driverId", "plannedStartAt"] }
    ],
    validate: {
        endsAfterStart() {
            if (this.plannedStartAt && this.plannedEndAt && this.plannedEndAt <= this.plannedStartAt) {
                throw new Error("El término del turno debe ser posterior a su inicio.")
            }
        }
    }
})

User.hasMany(Shift, { foreignKey: "driverId", as: "shifts", onDelete: "RESTRICT" })
Shift.belongsTo(User, { foreignKey: "driverId", as: "driver" })
Vehicle.hasMany(Shift, { foreignKey: "vehicleId", as: "shifts", onDelete: "RESTRICT" })
Shift.belongsTo(Vehicle, { foreignKey: "vehicleId", as: "vehicle" })

module.exports = Shift
