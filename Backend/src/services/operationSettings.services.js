const { OperationSetting } = require("../models")
const { operationConfig } = require("../config/operation")

// Lectura de los parámetros de operación definidos por el administrador (ADM-03).
// Mientras no exista un valor guardado se usa el de config/operation.js.
class OperationSettingsService {
    async getDelayToleranceMinutes() {
        const setting = await OperationSetting.findByPk(OperationSetting.KEYS.delayToleranceMinutes)
        const value = Number(setting?.value)

        return Number.isFinite(value) && value >= 0 ? value : operationConfig.defaultDelayToleranceMinutes
    }
}

module.exports = new OperationSettingsService()
