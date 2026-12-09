// Avance de un viaje sobre su recorrido. Lo comparten el seguimiento del pasajero (VIA-02, VIA-03)
// y la gestión del viaje del conductor (VEH-01), para que todos consideren superados los mismos paraderos.

const EARTH_RADIUS_METERS = 6371000

const toRadians = (value) => value * Math.PI / 180

// Distancia aproximada al cuadrado. Basta para comparar qué paradero está más cerca.
const squaredDistance = (latitudeA, longitudeA, latitudeB, longitudeB) => {
    const longitudeScale = Math.cos(toRadians((latitudeA + latitudeB) / 2))
    return (latitudeA - latitudeB) ** 2 + ((longitudeA - longitudeB) * longitudeScale) ** 2
}

// Distancia en metros entre dos coordenadas (fórmula de haversine).
const distanceMeters = (latitudeA, longitudeA, latitudeB, longitudeB) => {
    const latitudeDelta = toRadians(latitudeB - latitudeA)
    const longitudeDelta = toRadians(longitudeB - longitudeA)
    const a = Math.sin(latitudeDelta / 2) ** 2 +
        Math.cos(toRadians(latitudeA)) * Math.cos(toRadians(latitudeB)) * Math.sin(longitudeDelta / 2) ** 2
    return EARTH_RADIUS_METERS * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

// Posición del último paradero superado según una ubicación. El paradero más cercano todavía
// no se considera superado: solo los anteriores a él. "routeStops" debe venir ordenado por posición.
const positionFromLocation = (latitude, longitude, routeStops) => {
    if (latitude == null || longitude == null || !routeStops.length) return 0

    let nearest = routeStops[0]
    let nearestDistance = squaredDistance(latitude, longitude, nearest.stop.latitude, nearest.stop.longitude)

    for (const routeStop of routeStops.slice(1)) {
        const currentDistance = squaredDistance(latitude, longitude, routeStop.stop.latitude, routeStop.stop.longitude)

        if (currentDistance < nearestDistance) {
            nearest = routeStop
            nearestDistance = currentDistance
        }
    }

    return nearest.position - 1
}

// Avance de un viaje: el mayor entre el avance guardado (lastStopPosition) y el que indica la última ubicación.
// El valor guardado impide que el avance retroceda cuando el GPS se desvía cerca de un paradero anterior.
const getPassedPosition = (trip, routeStops) => {
    const stored = trip.lastStopPosition || 0
    const fromLocation = positionFromLocation(trip.lastLatitude, trip.lastLongitude, routeStops)

    return Math.max(stored, fromLocation)
}

module.exports = {
    squaredDistance,
    distanceMeters,
    positionFromLocation,
    getPassedPosition
}
