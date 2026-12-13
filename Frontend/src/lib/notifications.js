// Avisos dentro de la app (NTF-01). El backend los genera al consultarlos, así que la app pregunta
// cada cierto tiempo cuántos hay sin leer.

// Cada cuánto se consulta la cantidad de avisos sin leer mientras la app está abierta.
export const NOTIFICATIONS_POLL_MS = 30000

// Ícono y tono de cada tipo de aviso del pasajero.
const notificationTypes = {
    destination_next: { icon: "flag", tone: "primary" },
    trip_ended_early: { icon: "stop-circle", tone: "warning" },
    route_incident: { icon: "warning", tone: "danger" },
    favorite_line_suspended: { icon: "pause-circle", tone: "warning" }
}

const defaultType = { icon: "notifications", tone: "primary" }

export const notificationStyle = (type) => notificationTypes[type] ?? defaultType

// Pantalla relacionada con el aviso: el viaje si sigue en curso, o si no la línea.
// activeTripId: viaje de la vinculación activa del pasajero, o null.
export const notificationTarget = (notification, { activeTripId }) => {
    const reference = notification.reference ?? {}

    if (reference.tripId && reference.tripId === activeTripId) return "/viaje"
    if (reference.lineId) return `/lineas/${reference.lineId}`

    return null
}

export const unreadLabel = (count) => (count === 1 ? "1 aviso sin leer" : `${count} avisos sin leer`)
