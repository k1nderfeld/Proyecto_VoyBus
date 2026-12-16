import { formatTime } from "./format"

// Tonos de los estados que informa el backend para el conductor (VEH-01). Los textos llegan
// desde el backend en statusLabel; aquí solo se elige el color del Badge.

export const shiftStatusTone = (status) =>
    ({ in_progress: "success", planned: "primary", finished: "neutral" }[status] ?? "neutral")

export const plannedTripStatusTone = (status) =>
    ({ in_progress: "success", pending: "primary", finished: "neutral" }[status] ?? "neutral")

export const vehicleStatusTone = (status) =>
    ({
        operational: "success",
        operational_with_notes: "warning",
        maintenance: "warning",
        out_of_service: "danger"
    }[status] ?? "neutral")

// Estados del vehículo con los que no se pueden iniciar viajes.
export const vehicleBlocksTrips = (status) => status === "out_of_service" || status === "maintenance"

export const formatTimeRange = (from, to) => `${formatTime(from)} – ${formatTime(to)}`

// Mensaje de error al iniciar un viaje, con la hora desde o hasta la que se puede hacer cuando el backend la informa.
export const tripStartErrorMessage = (error) => {
    const data = error?.data

    if (data?.availableFrom) return `${error.message} Podrás iniciarlos desde las ${formatTime(data.availableFrom)}.`
    if (data?.availableUntil) return `${error.message} El plazo terminó a las ${formatTime(data.availableUntil)}.`

    return error?.message || "No se pudo iniciar el viaje. Inténtalo nuevamente."
}

/* ------------------- Cumplimiento de turnos y estado del vehículo (VEH-03) ------------------- */

// Estados del vehículo que puede informar el conductor. "En mantenimiento" solo lo asigna el administrador.
export const DRIVER_VEHICLE_STATUSES = [
    { value: "operational", label: "Operativo", description: "Sin problemas para circular." },
    {
        value: "operational_with_notes",
        label: "Operativo con observaciones",
        description: "Puede circular, pero tiene un problema que conviene revisar."
    },
    { value: "out_of_service", label: "Fuera de servicio", description: "No puede iniciar viajes nuevos." }
]

// Salvo "operativo", hay que describir el problema (misma regla que el backend).
export const vehicleStatusNeedsNotes = (status) => Boolean(status) && status !== "operational"

export const NOTES_MAX_LENGTH = 500

// Largo mínimo de una justificación o de la descripción de una incidencia (misma regla que el backend).
export const TEXT_MIN_LENGTH = 5

// Tono de cada resultado del cumplimiento: inicio, término o viaje del turno.
export const complianceTone = (status) =>
    ({
        on_time: "success",
        late: "warning",
        early: "warning",
        overdue: "warning",
        missed: "danger",
        not_performed: "danger",
        pending: "neutral"
    }[status] ?? "neutral")

// "12 min después" o "8 min antes" de la hora planificada. Sin diferencia, "a la hora planificada".
export const formatDifference = (minutes) => {
    if (minutes == null) return null
    if (minutes === 0) return "A la hora planificada"

    const amount = Math.abs(minutes)
    const unit = amount >= 60 ? `${Math.floor(amount / 60)} h ${amount % 60} min` : `${amount} min`

    return `${unit} ${minutes > 0 ? "después" : "antes"} de lo planificado`
}

export const incidentStatusTone = (status) => (status === "resolved" ? "success" : "warning")
