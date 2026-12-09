const { DataTypes, Model } = require("sequelize")
const db = require("../config/database")
const Shift = require("./shift")
const Route = require("./route")

// Viaje planificado dentro de un turno (ADM-03): recorrido, orden y horario previsto.
// Cuando el conductor lo inicia se crea el viaje real (Trip), que guarda la referencia en "shiftTripId".
class ShiftTrip extends Model {}

ShiftTrip.init({
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },

    shiftId: {
        type: DataTypes.INTEGER,
        allowNull: false
    },

    routeId: {
        type: DataTypes.INTEGER,
        allowNull: false
    },

    // Orden del viaje dentro del turno, desde 1.
    position: {
        type: DataTypes.INTEGER,
        allowNull: false,
        validate: {
            min: 1
        }
    },

    plannedStartAt: {
        type: DataTypes.DATE,
        allowNull: false
    },

    plannedEndAt: {
        type: DataTypes.DATE,
        allowNull: true
    }
}, {
    sequelize: db,
    modelName: "ShiftTrip",
    tableName: "shift_trips",
    timestamps: true,
    indexes: [
        { unique: true, fields: ["shiftId", "position"] }
    ]
})

Shift.hasMany(ShiftTrip, { foreignKey: "shiftId", as: "plannedTrips", onDelete: "CASCADE" })
ShiftTrip.belongsTo(Shift, { foreignKey: "shiftId", as: "shift" })
Route.hasMany(ShiftTrip, { foreignKey: "routeId", as: "shiftTrips", onDelete: "RESTRICT" })
ShiftTrip.belongsTo(Route, { foreignKey: "routeId", as: "route" })

module.exports = ShiftTrip
