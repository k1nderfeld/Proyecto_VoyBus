// Avisos dentro de la app (NTF-01, NTF-02 y NTF-03). El backend los genera al consultarlos, así que la app
// pregunta cada cierto tiempo cuántos hay sin leer.

// Cada cuánto se consulta la cantidad de avisos sin leer mientras la app está abierta.
export const NOTIFICATIONS_POLL_MS = 30000

// Ruta de los avisos según quién los recibe. Los invitados usan la de pasajeros con su token.
const notificationPaths = {
    driver: "/driver/notifications",
    admin: "/admin/notifications"
}

export const notificationsPath = (audience) => notificationPaths[audience] ?? "/notifications"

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
    gps_signal_lost: { icon: "cloud-offline", tone: "danger" },
    // Administrador (NTF-03). La falta de ubicación es un problema de actualización, no un incumplimiento.
    shift_not_started: { icon: "alarm", tone: "warning" },
    new_incident: { icon: "warning", tone: "danger" },
    vehicle_out_of_service: { icon: "construct", tone: "danger" },
    trip_location_stale: { icon: "cloud-offline", tone: "warning" }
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

// Registro relacionado con un aviso del administrador: el turno sin iniciar, el vehículo (donde se revisan
// sus incidencias y se cambia su estado) o el monitoreo del vehículo cuyo viaje no actualiza su ubicación.
const adminTarget = (notification) => {
    const reference = notification.reference ?? {}
    const vehicleId = reference.vehicle?.id

    switch (notification.type) {
        case "shift_not_started":
            return reference.shiftId ? `/admin/turnos/${reference.shiftId}` : "/admin/turnos"
        case "new_incident":
        case "vehicle_out_of_service":
            return vehicleId ? `/admin/vehiculos/${vehicleId}` : "/admin/incidencias"
        case "trip_location_stale":
            return vehicleId ? `/admin/monitoreo/${vehicleId}` : "/admin/monitoreo"
        default:
            return null
    }
}

// Pantalla relacionada con el aviso. Para el pasajero, el viaje si sigue en curso o si no la línea.
// activeTripId: viaje en curso del conductor o de la vinculación activa del pasajero, o null.
export const notificationTarget = (notification, { audience, activeTripId }) => {
    if (audience === "driver") return driverTarget(notification, activeTripId)
    if (audience === "admin") return adminTarget(notification)

    const reference = notification.reference ?? {}

    if (reference.tripId && reference.tripId === activeTripId) return "/viaje"
    if (reference.lineId) return `/lineas/${reference.lineId}`

    return null
}

// Conductor y vehículo relacionados con un aviso del administrador, por ejemplo
// { label: "Juan Pérez (CON-002) · BUS002 · ABCD12", icon: "person-outline" }. null si no indica ninguno.
export const notificationSubjects = (notification) => {
    const { driver, vehicle } = notification.reference ?? {}
    const parts = []

    if (driver) parts.push(driver.driverCode ? `${driver.name} (${driver.driverCode})` : driver.name)
    if (vehicle) parts.push(vehicle.plate ? `${vehicle.code} · ${vehicle.plate}` : vehicle.code)

    return parts.length ? { label: parts.join(" · "), icon: driver ? "person-outline" : "bus-outline" } : null
}

export const unreadLabel = (count) => (count === 1 ? "1 aviso sin leer" : `${count} avisos sin leer`)
