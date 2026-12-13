import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { AppState } from "react-native"
import { api, queryString } from "../api/client"
import { storage } from "../lib/storage"
import { GUEST_TOKEN_KEY, normalizeVehicleCode } from "../lib/passengerTrip"
import { useAuth } from "./AuthContext"

// Vinculación del pasajero con el vehículo en que viaja (VIA-01). La usan también la selección de destino
// (VIA-02) y el seguimiento de la solicitud (VIA-03). Pueden vincularse pasajeros con cuenta e invitados;
// el invitado se identifica con el token que entrega el backend, guardado en el teléfono.

// Cada cuánto se revisa si el viaje del vehículo sigue en curso mientras hay una vinculación activa.
const REFRESH_MS = 20000

const PassengerTripContext = createContext(null)

export function PassengerTripProvider({ children }) {
    const { user } = useAuth()
    // Conductores y administradores no se vinculan a vehículos.
    const enabled = !user || user.role === "passenger"
    const owner = user ? `user:${user.id}` : "guest"

    const [guestToken, setGuestToken] = useState(null)
    const [tokenLoaded, setTokenLoaded] = useState(false)
    // La vinculación se guarda junto con su dueño: al iniciar o cerrar sesión no se mezclan.
    const [state, setState] = useState({ owner: null, link: null, error: null })
    // Última vinculación que terminó porque el vehículo finalizó su viaje, para informarlo al pasajero.
    const [endedLink, setEndedLink] = useState(null)

    const ownerRef = useRef(owner)
    const linkRef = useRef(null)
    const unlinking = useRef(false)

    const current = enabled && state.owner === owner ? state : null
    const link = current?.link ?? null
    const loading = enabled && (!tokenLoaded || !current)

    // Se declaran antes que la carga para que, al cambiar de cuenta, la consulta ya use el dueño nuevo.
    useEffect(() => {
        ownerRef.current = owner
    }, [owner])

    useEffect(() => {
        linkRef.current = link
    }, [link])

    useEffect(() => {
        storage.get(GUEST_TOKEN_KEY).then((value) => {
            setGuestToken(value)
            setTokenLoaded(true)
        })
    }, [])

    // Los invitados envían su token; los pasajeros con cuenta se identifican con la sesión.
    const guestParams = useMemo(() => (user ? {} : { guestToken }), [user, guestToken])

    const refresh = useCallback(async () => {
        const requestOwner = ownerRef.current

        if (!enabled || !tokenLoaded) return null

        if (!user && !guestToken) {
            setState({ owner: requestOwner, link: null, error: null })
            return null
        }

        try {
            const response = await api.get(`/trips/links/active${queryString(guestParams)}`)

            if (ownerRef.current !== requestOwner) return null

            const previous = linkRef.current

            if (previous && !response.data && !unlinking.current) setEndedLink(previous)

            setState({ owner: requestOwner, link: response.data, error: null })
            return response.data
        } catch (requestError) {
            if (ownerRef.current !== requestOwner) return null

            // Sin conexión se conserva la vinculación conocida.
            setState((previous) => ({
                owner: requestOwner,
                link: previous.owner === requestOwner ? previous.link : null,
                error: requestError.message
            }))
            return null
        }
    }, [enabled, tokenLoaded, user, guestToken, guestParams])

    useEffect(() => {
        setEndedLink(null)
        refresh()
    }, [refresh])

    useEffect(() => {
        if (!link) return undefined

        const timer = setInterval(refresh, REFRESH_MS)
        const appState = AppState.addEventListener("change", (status) => {
            if (status === "active") refresh()
        })

        return () => {
            clearInterval(timer)
            appState.remove()
        }
    }, [link, refresh])

    // Consulta el vehículo, su línea y su sentido antes de confirmar la vinculación.
    const preview = useCallback(
        (code) =>
            api
                .get(`/trips/vehicles/${encodeURIComponent(normalizeVehicleCode(code))}`, { auth: false })
                .then((response) => response.data),
        []
    )

    const linkVehicle = useCallback(
        async (code, method) => {
            const response = await api.post("/trips/links", {
                code: normalizeVehicleCode(code),
                method,
                guestToken: user ? undefined : guestToken || undefined
            })
            const data = response.data

            if (!user && data.guestToken) {
                setGuestToken(data.guestToken)
                await storage.set(GUEST_TOKEN_KEY, data.guestToken)
            }

            setEndedLink(null)
            setState({ owner: ownerRef.current, link: data, error: null })
            return response
        },
        [user, guestToken]
    )

    const unlink = useCallback(async () => {
        unlinking.current = true

        try {
            const response = await api.delete(`/trips/links/active${queryString(guestParams)}`)
            setEndedLink(null)
            setState({ owner: ownerRef.current, link: null, error: null })
            return response
        } finally {
            unlinking.current = false
        }
    }, [guestParams])

    // Solicitud de parada (VIA-02). El backend reemplaza la solicitud pendiente si se elige otro paradero.
    const requestStop = useCallback(
        (stopId) => api.post("/trips/links/active/stop-requests", { stopId, ...guestParams }),
        [guestParams]
    )

    const cancelStopRequest = useCallback(
        () => api.delete(`/trips/links/active/stop-requests${queryString(guestParams)}`),
        [guestParams]
    )

    const dismissEnded = useCallback(() => setEndedLink(null), [])

    const value = useMemo(
        () => ({
            enabled,
            loading,
            link,
            endedLink: enabled ? endedLink : null,
            error: current?.error ?? null,
            guestParams,
            refresh,
            preview,
            linkVehicle,
            unlink,
            requestStop,
            cancelStopRequest,
            dismissEnded
        }),
        [
            enabled,
            loading,
            link,
            endedLink,
            current,
            guestParams,
            refresh,
            preview,
            linkVehicle,
            unlink,
            requestStop,
            cancelStopRequest,
            dismissEnded
        ]
    )

    return <PassengerTripContext.Provider value={value}>{children}</PassengerTripContext.Provider>
}

export const usePassengerTrip = () => useContext(PassengerTripContext)
