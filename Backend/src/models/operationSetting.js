const { DataTypes, Model } = require("sequelize")
const db = require("../config/database")

// Parámetros de la operación que define el administrador, como el margen de tolerancia para
// identificar atrasos (ADM-03, VEH-03). Se guardan como pares clave-valor.
class OperationSetting extends Model {}

OperationSetting.KEYS = {
    delayToleranceMinutes: "delay_tolerance_minutes"
}

OperationSetting.init({
    key: {
        type: DataTypes.STRING(50),
        primaryKey: true
    },

    value: {
        type: DataTypes.STRING(100),
        allowNull: false
    }
}, {
    sequelize: db,
    modelName: "OperationSetting",
    tableName: "operation_settings",
    timestamps: true
})

module.exports = OperationSetting
