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
