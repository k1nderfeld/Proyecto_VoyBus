// Parámetros y textos de la operación de viajes y turnos (módulo Conductor, turnos y vehículos).
// Los valores numéricos se pueden ajustar con variables de entorno sin modificar el código (RNF-15).

const readPositiveNumber = (name, fallback) => {
    const value = Number(process.env[name])
    return Number.isFinite(value) && value > 0 ? value : fallback
}

const operationConfig = {
    // Sin ubicaciones nuevas durante este tiempo, la última conocida se informa como atrasada.
    locationStaleSeconds: readPositiveNumber("LOCATION_STALE_SECONDS", 30),

    // Intervalo mínimo entre dos ubicaciones registradas del mismo viaje. Las más seguidas se descartan.
    locationMinIntervalSeconds: readPositiveNumber("LOCATION_MIN_INTERVAL_SECONDS", 2),

    // Una ubicación con un margen de error mayor no sirve para saber qué paraderos se superaron.
    maxLocationAccuracyMeters: readPositiveNumber("MAX_LOCATION_ACCURACY_METERS", 100),

    // Margen antes del inicio y después del término planificado del turno en que se pueden iniciar
    // el turno y sus viajes.
    shiftTripWindowMinutes: readPositiveNumber("SHIFT_TRIP_WINDOW_MINUTES", 60),

    // Cantidad máxima de ubicaciones por envío (por ejemplo, las acumuladas durante un corte de conexión).
    maxLocationsPerRequest: 50,

    // Cada cuántos segundos se sugiere a la app consultar las alertas de parada (VEH-02).
    stopAlertsPollSeconds: readPositiveNumber("STOP_ALERTS_POLL_SECONDS", 4),

    // Margen de tolerancia para atrasos mientras el administrador no defina otro (VEH-03, ADM-03).
    defaultDelayToleranceMinutes: readPositiveNumber("DEFAULT_DELAY_TOLERANCE_MINUTES", 5)
}

const tripStatusLabels = {
    in_progress: "En curso",
    finished: "Finalizado"
}

const shiftStatusLabels = {
    planned: "Planificado",
    in_progress: "En curso",
    finished: "Finalizado"
}

// Estado de un viaje planificado según el viaje real asociado.
const plannedTripStatusLabels = {
    pending: "Pendiente",
    in_progress: "En curso",
    finished: "Realizado"
}

const vehicleStatusLabels = {
    operational: "Operativo",
    operational_with_notes: "Operativo con observaciones",
    maintenance: "En mantenimiento",
    out_of_service: "Fuera de servicio"
}

// Estados del vehículo que permiten iniciar viajes (VEH-01, VEH-03).
const vehicleStatusesForTrips = ["operational", "operational_with_notes"]

const vehicleStatusSourceLabels = {
    shift_start: "Inicio de turno",
    shift_end: "Término de turno",
    incident: "Incidencia",
    admin: "Administrador"
}

const incidentCategoryLabels = {
    vehicle: "Vehículo",
    route: "Recorrido"
}

const incidentStatusLabels = {
    open: "Abierta",
    resolved: "Resuelta"
}

// Cumplimiento del turno: comparación entre los horarios planificados y los reales (VEH-03).
const complianceLabels = {
    start: {
        pending: "Pendiente",
        overdue: "Atrasado: el turno aún no comienza",
        missed: "No iniciado",
        on_time: "Inicio a tiempo",
        late: "Inicio con atraso"
    },
    end: {
        pending: "Pendiente",
        on_time: "Término a tiempo",
        early: "Término anticipado",
        late: "Término posterior a lo planificado"
    },
    trip: {
        pending: "Pendiente",
        overdue: "Atrasado: el viaje aún no comienza",
        not_performed: "No realizado",
        on_time: "Inicio a tiempo",
        late: "Inicio con atraso"
    }
}

const locationIgnoredLabels = {
    inaccurate: "La ubicación es demasiado imprecisa",
    outdated: "La ubicación es anterior a la última registrada",
    too_frequent: "La ubicación llegó demasiado pronto después de la anterior"
}

const staleLocationNotice = "La ubicación no se ha actualizado recientemente. Se muestra la última posición conocida."

module.exports = {
    operationConfig,
    tripStatusLabels,
    shiftStatusLabels,
    plannedTripStatusLabels,
    vehicleStatusLabels,
    vehicleStatusesForTrips,
    vehicleStatusSourceLabels,
    incidentCategoryLabels,
    incidentStatusLabels,
    complianceLabels,
    locationIgnoredLabels,
    staleLocationNotice
}
