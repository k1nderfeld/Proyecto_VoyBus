// Avisos dentro de la app (NTF-01 y NTF-02). El backend los genera al consultarlos, así que la app
// pregunta cada cierto tiempo cuántos hay sin leer.

// Cada cuánto se consulta la cantidad de avisos sin leer mientras la app está abierta.
export const NOTIFICATIONS_POLL_MS = 30000

// Ruta de los avisos según quién los recibe. Los invitados usan la de pasajeros con su token.
export const notificationsPath = (audience) => (audience === "driver" ? "/driver/notifications" : "/notifications")

// Ícono y tono de cada tipo de aviso.
const notificationTypes = {
    // Pasajero (NTF-01).
    destination_next: { icon: "flag", tone: "primary" },
    trip_ended_early: { icon: "stop-circle", tone: "warning" },
    favorite_line_suspended: { icon: "pause-circle", tone: "warning" },
    // Pasajero y conductor.
    route_incident: { icon: "warning", tone: "danger" },
    // Conductor (NTF-02).
    shift_starting_soon: { icon: "alarm", tone: "primary" },
    shift_assigned: { icon: "calendar", tone: "primary" },
    shift_updated: { icon: "create", tone: "warning" },
    shift_removed: { icon: "calendar-clear", tone: "warning" },
    vehicle_status_changed: { icon: "construct", tone: "warning" },
    gps_signal_lost: { icon: "cloud-offline", tone: "danger" }
}

const defaultType = { icon: "notifications", tone: "primary" }

export const notificationStyle = (type) => notificationTypes[type] ?? defaultType

// Pantalla relacionada con un aviso del conductor: el viaje si sigue en curso, el turno afectado o, si el
// turno ya no le pertenece, la lista de sus turnos.
const driverTarget = (notification, activeTripId) => {
    const reference = notification.reference ?? {}

    switch (notification.type) {
        case "shift_removed":
            return "/conductor/turnos"
        case "shift_starting_soon":
        case "shift_assigned":
        case "shift_updated":
        case "vehicle_status_changed":
            return reference.shiftId ? `/conductor/turnos/${reference.shiftId}` : "/turno"
        case "route_incident":
            if (reference.tripId && reference.tripId === activeTripId) return "/conductor/viaje"
            return reference.lineId ? `/lineas/${reference.lineId}` : null
        case "gps_signal_lost":
            return reference.tripId && reference.tripId === activeTripId ? "/conductor/viaje" : null
        default:
            return null
    }
}

// Pantalla relacionada con el aviso. Para el pasajero, el viaje si sigue en curso o si no la línea.
// activeTripId: viaje en curso del conductor o de la vinculación activa del pasajero, o null.
export const notificationTarget = (notification, { audience, activeTripId }) => {
    if (audience === "driver") return driverTarget(notification, activeTripId)

    const reference = notification.reference ?? {}

    if (reference.tripId && reference.tripId === activeTripId) return "/viaje"
    if (reference.lineId) return `/lineas/${reference.lineId}`

    return null
}

export const unreadLabel = (count) => (count === 1 ? "1 aviso sin leer" : `${count} avisos sin leer`)
