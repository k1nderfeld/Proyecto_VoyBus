const { VehicleStatusLog } = require("../models")
const { vehicleStatusLabels, vehicleStatusSourceLabels } = require("../config/operation")

// Registro del estado de un vehículo (VEH-03, ADM-02). Actualiza el estado actual del vehículo y deja
// el informe en la bitácora con su fecha, responsable y observaciones.
class VehicleStatusService {
    async record(vehicle, { status, notes, source, reportedById, shiftId = null, incidentId = null }, transaction) {
        const previousStatus = vehicle.status

        if (previousStatus !== status) {
            await vehicle.update({ status }, { transaction })
        }

        return VehicleStatusLog.create({
            vehicleId: vehicle.id,
            status,
            previousStatus,
            notes: notes || null,
            source,
            reportedById,
            shiftId,
            incidentId
        }, { transaction })
    }

    formatLog(log) {
        return {
            id: log.id,
            status: log.status,
            statusLabel: vehicleStatusLabels[log.status] ?? log.status,
            previousStatus: log.previousStatus,
            notes: log.notes,
            source: log.source,
            sourceLabel: vehicleStatusSourceLabels[log.source] ?? log.source,
            reportedAt: log.createdAt
        }
    }
}

module.exports = new VehicleStatusService()
