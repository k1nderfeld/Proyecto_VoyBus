const { DataTypes, Model } = require("sequelize")
const db = require("../config/database")
const User = require("./user")
const Route = require("./route")
const Vehicle = require("./vehicle")
const ShiftTrip = require("./shiftTrip")

// Viaje de un vehículo sobre un recorrido (VEH-01): se crea al iniciarlo y se cierra al finalizarlo.
class Trip extends Model {}

Trip.STATUSES = ["in_progress", "finished"]

Trip.init({
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },

    routeId: {
        type: DataTypes.INTEGER,
        allowNull: false
    },

    vehicleId: {
        type: DataTypes.INTEGER,
        allowNull: false
    },

    driverId: {
        type: DataTypes.INTEGER,
        allowNull: true
    },

    status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: "in_progress",
        validate: {
            isIn: [Trip.STATUSES]
        }
    },

    startedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
    },

    endedAt: {
        type: DataTypes.DATE,
        allowNull: true
    },

    lastLatitude: {
        type: DataTypes.DOUBLE,
        allowNull: true,
        validate: {
            min: -90,
            max: 90
        }
    },

    lastLongitude: {
        type: DataTypes.DOUBLE,
        allowNull: true,
        validate: {
            min: -180,
            max: 180
        }
    },

    lastPositionAt: {
        type: DataTypes.DATE,
        allowNull: true
    },

    // Margen de error en metros informado por el GPS para la última ubicación.
    lastAccuracy: {
        type: DataTypes.DOUBLE,
        allowNull: true
    },

    // Posición del último paradero superado (0 = ninguno). Solo avanza: ver utils/tripProgress.js.
    lastStopPosition: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0
    },

    // Viaje planificado del turno que se está realizando. Es null en los viajes creados sin turno.
    // Un viaje planificado solo puede iniciarse una vez (índice único).
    shiftTripId: {
        type: DataTypes.INTEGER,
        allowNull: true
    }
}, {
    sequelize: db,
    modelName: "Trip",
    tableName: "trips",
    timestamps: true,
    indexes: [
        { name: "trips_shift_trip_id_unique", unique: true, fields: ["shiftTripId"] },
        { fields: ["driverId", "status"] }
    ]
})

Route.hasMany(Trip, { foreignKey: "routeId", as: "trips", onDelete: "RESTRICT" })
Trip.belongsTo(Route, { foreignKey: "routeId", as: "route" })
Vehicle.hasMany(Trip, { foreignKey: "vehicleId", as: "trips", onDelete: "RESTRICT" })
Trip.belongsTo(Vehicle, { foreignKey: "vehicleId", as: "vehicle" })
User.hasMany(Trip, { foreignKey: "driverId", as: "drivenTrips", onDelete: "SET NULL" })
Trip.belongsTo(User, { foreignKey: "driverId", as: "driver" })
ShiftTrip.hasOne(Trip, { foreignKey: "shiftTripId", as: "trip", onDelete: "RESTRICT" })
Trip.belongsTo(ShiftTrip, { foreignKey: "shiftTripId", as: "shiftTrip" })

module.exports = Trip
