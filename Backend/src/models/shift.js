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
    },

    // Horas reales de inicio y término (VEH-03). Se comparan con las planificadas para identificar
    // atrasos y términos anticipados; nunca se modifican después de registrarse.
    actualStartAt: {
        type: DataTypes.DATE,
        allowNull: true
    },

    actualEndAt: {
        type: DataTypes.DATE,
        allowNull: true
    },

    // Estado en que el conductor recibe el vehículo al iniciar el turno y en que lo entrega al terminarlo.
    startVehicleStatus: {
        type: DataTypes.STRING(30),
        allowNull: true
    },

    startVehicleNotes: {
        type: DataTypes.STRING(500),
        allowNull: true
    },

    endVehicleStatus: {
        type: DataTypes.STRING(30),
        allowNull: true
    },

    endVehicleNotes: {
        type: DataTypes.STRING(500),
        allowNull: true
    },

    // Justificaciones del conductor ante un inicio con atraso o un término anticipado.
    startJustification: {
        type: DataTypes.STRING(500),
        allowNull: true
    },

    startJustifiedAt: {
        type: DataTypes.DATE,
        allowNull: true
    },

    endJustification: {
        type: DataTypes.STRING(500),
        allowNull: true
    },

    endJustifiedAt: {
        type: DataTypes.DATE,
        allowNull: true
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
