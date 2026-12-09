import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { AccessibilityInfo, AppState } from "react-native"
import { usePathname } from "expo-router"
import { api, queryString } from "../api/client"
import { storage } from "../lib/storage"
import { playStopAlert, releaseStopAlertSound } from "../lib/alertSound"
import { useDriverTrip } from "./DriverTripContext"
import { useToast } from "./ToastContext"

// Recepción de alertas de parada del conductor (VEH-02).
// Mientras hay un viaje en curso se consultan las solicitudes cada pocos segundos (el backend indica
// cada cuánto en pollAfterSeconds). Cada respuesta trae un cursor, el de la última solicitud conocida,
// que se envía en la consulta siguiente: así solo se avisan las solicitudes nuevas. El cursor se guarda
// en el teléfono para no repetir alertas si la app se cierra o pierde la conexión.

export const TRIP_SCREEN = "/conductor/viaje"

const DEFAULT_POLL_MS = 4000
const RETRY_POLL_MS = 8000
const cursorKey = (tripId) => `voybus.alertas.${tripId}`

const requestCountLabel = (count) => (count === 1 ? "1 solicitud" : `${count} solicitudes`)

// Texto del aviso: el paradero y su cantidad de solicitudes, o la lista si llegaron varios a la vez.
export const alertMessage = (alerts) =>
    alerts.length === 1
        ? `Parada solicitada en ${alerts[0].stop.name} (${requestCountLabel(alerts[0].requestCount)}).`
        : `Paradas solicitadas en ${alerts.map((alert) => alert.stop.name).join(", ")}.`

const StopAlertsContext = createContext(null)

export function StopAlertsProvider({ children }) {
    const toast = useToast()
    const pathname = usePathname()
    const { trip, startedTripId, refresh } = useDriverTrip()
    const tripId = trip?.status === "in_progress" ? trip.id : null

    const [state, setState] = useState({ tripId: null, data: null, error: null })
    const [latestAlert, setLatestAlert] = useState(null)

    // Se leen desde la consulta periódica, que no debe reiniciarse cuando cambian.
    const pathnameRef = useRef(pathname)
    const startedTripIdRef = useRef(startedTripId)

    useEffect(() => {
        pathnameRef.current = pathname
        startedTripIdRef.current = startedTripId
    }, [pathname, startedTripId])

    const notify = useCallback(
        (tripId, alerts, cursor) => {
            const message = alertMessage(alerts)

            playStopAlert()
            AccessibilityInfo.announceForAccessibility?.(message)

            // En la pantalla del viaje se muestra el aviso propio; en las demás, un aviso breve.
            // Así, al volver al viaje no reaparece una alerta que ya se vio.
            if (pathnameRef.current === TRIP_SCREEN) setLatestAlert({ id: cursor, tripId, alerts, message })
            else toast.info(message)
        },
        [toast]
    )

    useEffect(() => {
        if (!tripId) return undefined

        let active = true
        let timer = null
        let cursor
        let inFlight = false
        const key = cursorKey(tripId)

        const poll = async () => {
            if (inFlight) return

            inFlight = true
            clearTimeout(timer)
            let delay = RETRY_POLL_MS

            try {
                if (cursor === undefined) {
                    const saved = await storage.get(key)
                    // En un viaje recién iniciado en este teléfono todas las solicitudes son nuevas.
                    // Sin cursor (por ejemplo, otro teléfono) se muestra la lista sin avisar.
                    cursor = saved != null ? Number(saved) : startedTripIdRef.current === tripId ? 0 : null
                }

                const response = await api.get(`/driver/trips/current/stop-alerts${queryString({ after: cursor })}`)
                const data = response.data

                if (!active) return

                // El viaje terminó (por ejemplo, desde otro teléfono): se actualiza el viaje en curso.
                if (!data || data.tripId !== tripId) {
                    inFlight = false
                    refresh()
                    return
                }

                cursor = data.cursor
                storage.set(key, String(data.cursor))
                setState({ tripId, data, error: null })

                if (data.hasNewAlerts) notify(tripId, data.newAlerts, data.cursor)

                delay = (data.pollAfterSeconds || DEFAULT_POLL_MS / 1000) * 1000
            } catch (error) {
                if (active) setState((current) => ({ ...current, error: error.message }))
            }

            inFlight = false
            if (active) timer = setTimeout(poll, delay)
        }

        poll()

        // Al volver a la app se consulta de inmediato: así llegan las solicitudes recibidas mientras tanto.
        const appState = AppState.addEventListener("change", (status) => {
            if (status === "active" && active) poll()
        })

        return () => {
            active = false
            clearTimeout(timer)
            appState.remove()
        }
    }, [tripId, notify, refresh])

    // Al terminar el viaje se borra su cursor y se libera el sonido.
    const previousTripId = useRef(null)

    useEffect(() => {
        const previous = previousTripId.current
        previousTripId.current = tripId

        if (previous && previous !== tripId) {
            storage.remove(cursorKey(previous))
            releaseStopAlertSound()
        }
    }, [tripId])

    const dismissAlert = useCallback(() => setLatestAlert(null), [])

    const current = tripId && state.tripId === tripId ? state : null
    const visibleAlert = tripId && latestAlert?.tripId === tripId ? latestAlert : null

    const value = useMemo(
        () => ({
            pending: current?.data?.pending ?? [],
            totalRequests: current?.data?.totalRequests ?? 0,
            checkedAt: current?.data?.checkedAt ?? null,
            loaded: Boolean(current),
            error: current?.error ?? null,
            latestAlert: visibleAlert,
            dismissAlert
        }),
        [current, visibleAlert, dismissAlert]
    )

    return <StopAlertsContext.Provider value={value}>{children}</StopAlertsContext.Provider>
}

export const useStopAlerts = () => useContext(StopAlertsContext)
