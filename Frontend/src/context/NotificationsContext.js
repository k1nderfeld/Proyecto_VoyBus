import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { AppState } from "react-native"
import { api, queryString } from "../api/client"
import { NOTIFICATIONS_POLL_MS, notificationsPath } from "../lib/notifications"
import { useAuth } from "./AuthContext"
import { usePassengerTrip } from "./PassengerTripContext"
import { useToast } from "./ToastContext"

// Avisos dentro de la app (NTF-01, NTF-02 y NTF-03). Consulta cada cierto tiempo cuántos avisos hay sin
// leer y, si llega uno nuevo mientras la app está abierta, lo muestra como aviso breve. Los pasajeros con
// cuenta reciben avisos de su viaje y de sus líneas favoritas; los invitados, solo de su viaje, identificados
// con el token de su vinculación (VIA-01). Los conductores reciben avisos de su turno, su vehículo y su viaje.
// Los administradores comparten una misma bandeja con las situaciones de la operación que requieren revisión.

const NotificationsContext = createContext(null)

// Quién recibe los avisos: "passenger" (con cuenta o invitado), "driver", "admin" o null si no corresponde.
const audienceOf = (user, guestToken) => {
    if (!user) return guestToken ? "passenger" : null
    if (["passenger", "driver", "admin"].includes(user.role)) return user.role
    return null
}

export function NotificationsProvider({ children }) {
    const { user, ready } = useAuth()
    const { guestParams } = usePassengerTrip()
    const toast = useToast()
    const guestToken = user ? null : guestParams?.guestToken ?? null
    // Hasta recuperar la sesión guardada no se sabe si la consulta es de una cuenta o de un invitado.
    const audience = ready ? audienceOf(user, guestToken) : null
    const available = Boolean(audience)
    const basePath = notificationsPath(audience)
    // Los avisos se guardan junto con su dueño: al iniciar o cerrar sesión no se mezclan.
    const owner = !available ? null : user ? `user:${user.id}` : `guest:${guestToken}`
    const params = useMemo(() => (guestToken ? { guestToken } : {}), [guestToken])

    const [state, setState] = useState({ owner: null, unreadCount: 0 })
    const ownerRef = useRef(owner)
    // Última cantidad conocida, para detectar avisos nuevos. La primera consulta no se anuncia.
    const lastCount = useRef(null)

    useEffect(() => {
        ownerRef.current = owner
    }, [owner])

    const remember = useCallback((requestOwner, unreadCount) => {
        lastCount.current = { owner: requestOwner, count: unreadCount }
        setState({ owner: requestOwner, unreadCount })
    }, [])

    const announceNewest = useCallback(
        async (requestOwner) => {
            try {
                const response = await api.get(`${basePath}${queryString({ ...params, unread: "true", limit: 1 })}`)
                const newest = response.data.items[0]

                if (newest && ownerRef.current === requestOwner) toast.info(`${newest.title}. ${newest.message}`)
            } catch {
                // Si falla, el aviso igual queda en la lista.
            }
        },
        [basePath, params, toast]
    )

    const refresh = useCallback(async () => {
        const requestOwner = ownerRef.current

        if (!available) return null

        try {
            const response = await api.get(`${basePath}/unread-count${queryString(params)}`)

            if (ownerRef.current !== requestOwner) return null

            const count = response.data.unreadCount
            const previous = lastCount.current

            if (previous?.owner === requestOwner && count > previous.count) announceNewest(requestOwner)

            remember(requestOwner, count)
            return count
        } catch {
            // Sin conexión se mantiene la última cantidad conocida.
            return null
        }
    }, [available, basePath, params, announceNewest, remember])

    useEffect(() => {
        if (!available) return undefined

        refresh()
        const timer = setInterval(refresh, NOTIFICATIONS_POLL_MS)
        const appState = AppState.addEventListener("change", (status) => {
            if (status === "active") refresh()
        })

        return () => {
            clearInterval(timer)
            appState.remove()
        }
    }, [available, refresh])

    // Página de avisos, del más reciente al más antiguo. También actualiza la cantidad sin leer.
    const list = useCallback(
        ({ page, limit, unreadOnly, signal }) => {
            const requestOwner = ownerRef.current

            return api
                .get(`${basePath}${queryString({ ...params, unread: unreadOnly ? "true" : undefined, page, limit })}`, {
                    signal
                })
                .then((response) => {
                    if (ownerRef.current === requestOwner) remember(requestOwner, response.data.unreadCount)
                    return response.data
                })
        },
        [basePath, params, remember]
    )

    const markRead = useCallback(
        async (notificationId) => {
            const response = await api.patch(`${basePath}/${notificationId}/read${queryString(params)}`)
            refresh()
            return response
        },
        [basePath, params, refresh]
    )

    const markAllRead = useCallback(async () => {
        const requestOwner = ownerRef.current
        const response = await api.patch(`${basePath}/read-all${queryString(params)}`)

        if (ownerRef.current === requestOwner) remember(requestOwner, 0)
        return response
    }, [basePath, params, remember])

    const value = useMemo(
        () => ({
            available,
            audience,
            owner,
            unreadCount: available && state.owner === owner ? state.unreadCount : 0,
            refresh,
            list,
            markRead,
            markAllRead
        }),
        [available, audience, owner, state, refresh, list, markRead, markAllRead]
    )

    return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
}

export const useNotifications = () => useContext(NotificationsContext)
