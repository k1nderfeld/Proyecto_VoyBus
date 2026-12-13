import { formatRelative, formatTime } from "./format"

// Utilidades del monitoreo de la operación (ADM-04).

export const MONITORING_REFRESH_MS = 10000

// Texto y tono de la última ubicación de un vehículo. Una ubicación atrasada conserva la hora de su
// última actualización; la falta de señal no finaliza el viaje ni marca al conductor como ausente.
export const locationStatus = (location) => {
    if (!location) {
        return { stale: true, tone: "warning", badge: "Sin ubicación", text: "Aún no se recibe la ubicación del conductor." }
    }

    const time = `${formatRelative(location.updatedAt)} (${formatTime(location.updatedAt)})`

    return location.isStale
        ? { stale: true, tone: "warning", badge: "Ubicación atrasada", text: `Última ubicación ${time}` }
        : { stale: false, tone: "success", badge: "En línea", text: `Actualizada ${time}` }
}

// Marcador del vehículo en el mapa: el color de su línea, o el de advertencia si la ubicación está atrasada.
export const vehicleMarker = (item, { colors, id = item.vehicle.id }) => {
    const status = locationStatus(item.location)

    return {
        id,
        latitude: item.location.latitude,
        longitude: item.location.longitude,
        title: `${item.vehicle.code} · Línea ${item.line.code}${status.stale ? " · Ubicación atrasada" : ""}`,
        description: `${item.route.directionLabel} · ${status.text}`,
        color: status.stale ? colors.warning : item.line.color
    }
}
