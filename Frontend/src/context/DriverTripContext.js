import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { AppState } from "react-native"
import * as Location from "expo-location"
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake"
import { api } from "../api/client"
import { useAuth } from "./AuthContext"

// Viaje en curso del conductor y envío de su ubicación (VEH-01).
// Está sobre la navegación para que la ubicación se siga enviando aunque el conductor cambie de pantalla.
// La ubicación se lee solo con la app abierta: si pasa a segundo plano, el vehículo queda con la última
// posición conocida y se informa como atrasada (RNF-12). Al finalizar el viaje se deja de leer (RNF-14).

// Mismo valor por defecto que LOCATION_STALE_SECONDS del backend.
export const LOCATION_STALE_SECONDS = 30

export const LOCATION_REQUIRED_MESSAGE = "Debes habilitar la ubicación del teléfono para iniciar el viaje."
const LOCATION_DURING_TRIP_MESSAGE = "Debes habilitar la ubicación del teléfono para compartirla mientras dure el viaje."
const GPS_DISABLED_MESSAGE = "Activa el GPS del teléfono para compartir la ubicación del viaje."
const LOCATION_FAILED_MESSAGE = "No pudimos leer la ubicación del teléfono. Revisa que el GPS esté activado."

const SEND_INTERVAL_MS = 5000
// El backend descarta las ubicaciones que llegan con menos de 2 segundos de diferencia.
const MIN_POINT_INTERVAL_MS = 3000
// Máximo de ubicaciones por envío que acepta el backend.
const MAX_BATCH = 50
// Sin conexión se guardan hasta 500 ubicaciones (unos 40 minutos); después se descartan las más antiguas.
const MAX_QUEUE = 500
const KEEP_AWAKE_TAG = "voybus-viaje"

const emptySync = { pending: 0, lastSentAt: null, offline: false }

const toPoint = (position) => ({
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracy: position.coords.accuracy ?? null,
    recordedAt: new Date(position.timestamp || Date.now()).toISOString()
})

// Devuelve el motivo por el que no se puede usar la ubicación, o null si está disponible.
const checkLocationAccess = async () => {
    const servicesEnabled = await Location.hasServicesEnabledAsync().catch(() => true)

    if (!servicesEnabled) return GPS_DISABLED_MESSAGE

    const { status } = await Location.requestForegroundPermissionsAsync()

    return status === "granted" ? null : LOCATION_REQUIRED_MESSAGE
}

const DriverTripContext = createContext(null)

export function DriverTripProvider({ children }) {
    const { user } = useAuth()
    const userId = user?.role === "driver" ? user.id : null

    // El viaje se guarda junto con el conductor al que pertenece: al cambiar de cuenta no se mezcla.
    const [tripState, setTripState] = useState({ userId: null, data: null, error: null })
    const [sync, setSync] = useState(emptySync)
    const [locationError, setLocationError] = useState(null)
    const [retryKey, setRetryKey] = useState(0)
    // Viaje iniciado desde este teléfono en la sesión actual (lo usan las alertas de parada, VEH-02).
    const [startedTripId, setStartedTripId] = useState(null)

    const queue = useRef([])
    const sending = useRef(false)
    const activeTripId = useRef(null)
    const lastPointAt = useRef(0)
    const locationErrorRef = useRef(null)

    const loaded = Boolean(userId) && tripState.userId === userId
    const trip = loaded ? tripState.data : null
    const tripId = trip?.status === "in_progress" ? trip.id : null

    useEffect(() => {
        locationErrorRef.current = locationError
    }, [locationError])

    const refresh = useCallback(async () => {
        if (!userId) return null

        try {
            const response = await api.get("/driver/trips/current")
            setTripState({ userId, data: response.data, error: null })
            return response.data
        } catch (error) {
            // Sin conexión se conserva el viaje que ya se conocía.
            setTripState((current) => ({
                userId,
                data: current.userId === userId ? current.data : null,
                error: error.message
            }))
            return null
        }
    }, [userId])

    useEffect(() => {
        if (userId) refresh()
    }, [userId, refresh])

    // Envía las ubicaciones pendientes en orden, de a 50. Si no hay conexión quedan guardadas
    // y se envían juntas al recuperarla, cada una con su hora (recordedAt).
    const flush = useCallback(async () => {
        const id = activeTripId.current

        if (!id || sending.current || !queue.current.length) return

        sending.current = true
        const batch = queue.current.slice(0, MAX_BATCH)
        let sendMore = false

        try {
            const response = await api.post(`/driver/trips/${id}/locations`, { locations: batch })

            queue.current = queue.current.slice(batch.length)
            sendMore = queue.current.length > 0
            setSync({ pending: queue.current.length, lastSentAt: new Date().toISOString(), offline: false })
            setTripState((current) =>
                current.data?.id === id
                    ? {
                        ...current,
                        data: { ...current.data, location: response.data.location, progress: response.data.progress }
                    }
                    : current
            )
        } catch (error) {
            if (error.status === 0) {
                setSync((current) => ({ ...current, pending: queue.current.length, offline: true }))
            } else if (error.status === 404 || error.status === 409) {
                // El viaje ya no está en curso (por ejemplo, se finalizó desde otro teléfono).
                queue.current = []
                activeTripId.current = null
                setSync(emptySync)
                refresh()
            } else if (error.status === 400) {
                // Un grupo rechazado por formato no se reintenta, para no bloquear los siguientes.
                queue.current = queue.current.slice(batch.length)
                setSync((current) => ({ ...current, pending: queue.current.length }))
            }
        } finally {
            sending.current = false
        }

        if (sendMore) flush()
    }, [refresh])

    const enqueue = useCallback(
        (point) => {
            const time = Date.parse(point.recordedAt)

            if (time - lastPointAt.current < MIN_POINT_INTERVAL_MS) return

            lastPointAt.current = time
            queue.current = [...queue.current, point].slice(-MAX_QUEUE)
            setSync((current) => ({ ...current, pending: queue.current.length }))
            flush()
        },
        [flush]
    )

    // Mientras hay un viaje en curso: se lee la ubicación, se envía cada pocos segundos
    // y la pantalla se mantiene encendida.
    useEffect(() => {
        if (!tripId) return undefined

        let cancelled = false
        let subscription = null
        activeTripId.current = tripId
        activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {})

        const watch = async () => {
            const problem = await checkLocationAccess()

            if (cancelled) return

            setLocationError(problem === LOCATION_REQUIRED_MESSAGE ? LOCATION_DURING_TRIP_MESSAGE : problem)

            if (problem) return

            subscription = await Location.watchPositionAsync(
                { accuracy: Location.Accuracy.High, timeInterval: SEND_INTERVAL_MS, distanceInterval: 0 },
                (position) => enqueue(toPoint(position))
            )

            if (cancelled) subscription.remove()
        }

        watch().catch(() => {
            if (!cancelled) setLocationError(LOCATION_FAILED_MESSAGE)
        })

        const timer = setInterval(flush, SEND_INTERVAL_MS)

        // Al volver a la app se envía lo pendiente y, si faltaba el permiso, se vuelve a revisar.
        const appState = AppState.addEventListener("change", (state) => {
            if (state !== "active") return
            flush()
            if (locationErrorRef.current) setRetryKey((current) => current + 1)
        })

        return () => {
            cancelled = true
            activeTripId.current = null
            subscription?.remove()
            clearInterval(timer)
            appState.remove()
            Promise.resolve()
                .then(() => deactivateKeepAwake(KEEP_AWAKE_TAG))
                .catch(() => {})
        }
    }, [tripId, retryKey, enqueue, flush])

    const retryLocation = useCallback(() => setRetryKey((current) => current + 1), [])

    // Inicia un viaje planificado del turno con la ubicación actual del teléfono (obligatoria).
    const startTrip = useCallback(
        async (shiftTripId) => {
            const problem = await checkLocationAccess()

            if (problem) throw new Error(problem)

            let position

            try {
                position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
            } catch {
                throw new Error(LOCATION_FAILED_MESSAGE)
            }

            const point = toPoint(position)
            const response = await api.post("/driver/trips", { shiftTripId, ...point })

            queue.current = []
            lastPointAt.current = Date.parse(point.recordedAt)
            setSync({ ...emptySync, lastSentAt: new Date().toISOString() })
            setLocationError(null)
            setTripState({ userId, data: response.data, error: null })
            setStartedTripId(response.data.id)

            return response
        },
        [userId]
    )

    // Antes de finalizar se intenta enviar lo pendiente, para que el avance quede completo.
    const finishTrip = useCallback(async () => {
        const id = activeTripId.current ?? tripId

        await flush()

        try {
            const response = await api.post(`/driver/trips/${id}/finish`)

            activeTripId.current = null
            queue.current = []
            setSync(emptySync)
            setTripState({ userId, data: null, error: null })

            return response
        } catch (error) {
            if (error.status === 409) refresh()
            throw error
        }
    }, [flush, refresh, tripId, userId])

    const value = useMemo(
        () => ({
            trip,
            loading: Boolean(userId) && !loaded,
            error: loaded ? tripState.error : null,
            sync,
            startedTripId,
            locationError: tripId ? locationError : null,
            startTrip,
            finishTrip,
            refresh,
            retryLocation
        }),
        [trip, userId, loaded, tripState.error, sync, startedTripId, tripId, locationError, startTrip, finishTrip, refresh, retryLocation]
    )

    return <DriverTripContext.Provider value={value}>{children}</DriverTripContext.Provider>
}

export const useDriverTrip = () => useContext(DriverTripContext)
