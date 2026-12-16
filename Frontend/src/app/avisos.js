import { useCallback, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { router, useFocusEffect } from "expo-router"
import { AppText } from "../components/AppText"
import { Button } from "../components/Button"
import { NotificationCard } from "../components/NotificationCard"
import { PagedList } from "../components/PagedList"
import { Screen } from "../components/Screen"
import { ScreenHeader } from "../components/ScreenHeader"
import { Segmented } from "../components/Segmented"
import { EmptyState, Notice } from "../components/States"
import { useAuth } from "../context/AuthContext"
import { useDriverTrip } from "../context/DriverTripContext"
import { useNotifications } from "../context/NotificationsContext"
import { usePassengerTrip } from "../context/PassengerTripContext"
import { useTheme } from "../context/ThemeContext"
import { useToast } from "../context/ToastContext"
import { usePagedList } from "../hooks/usePagedList"
import { notificationSubjects, notificationTarget, unreadLabel } from "../lib/notifications"

const PAGE_SIZE = 20

const filters = [
    { value: "all", label: "Todos" },
    { value: "unread", label: "Sin leer" }
]

// Texto de la lista vacía según quién recibe los avisos.
const emptyDescriptions = {
    passenger:
        "Te avisaremos cuando tu paradero sea el siguiente, si tu viaje termina antes de tu destino, si hay una incidencia en tu recorrido o si se suspende una línea favorita.",
    driver:
        "Te avisaremos cuando tu turno esté por comenzar, si cambia tu asignación o el estado de tu vehículo, si hay una incidencia en tu recorrido o si se pierde la ubicación durante el viaje.",
    admin:
        "Aquí aparecerán los turnos que no comenzaron dentro de la tolerancia, las incidencias nuevas, los vehículos fuera de servicio y los viajes que dejan de actualizar su ubicación."
}

// Título y pantalla de regreso según quién recibe los avisos.
const titles = { admin: "Avisos de la operación" }
const fallbacks = { driver: "/turno", admin: "/panel" }

// Avisos del pasajero (NTF-01): su paradero de destino es el siguiente, el viaje finalizó antes de su
// destino, una incidencia afecta su recorrido o una línea favorita está suspendida.
// Avisos del conductor (NTF-02): su turno está por comenzar, se le asignó, modificó o quitó un turno,
// cambió el estado de su vehículo, hay una incidencia en su recorrido o no se recibe su ubicación.
// Avisos del administrador (NTF-03): turnos sin iniciar, incidencias nuevas, vehículos fuera de servicio y
// viajes que no actualizan su ubicación, con el conductor o vehículo relacionado.
// Al tocar un aviso se marca como leído y se abre la información relacionada.
export default function NotificationsScreen() {
    const { user } = useAuth()
    const { available, owner } = useNotifications()

    if (!available) {
        return (
            <Screen>
                <ScreenHeader title="Avisos" fallback="/" />
                {user ? (
                    <EmptyState
                        icon="notifications-outline"
                        title="Avisos para pasajeros y conductores"
                        description="Esta sección muestra los avisos del viaje de los pasajeros y de la jornada de los conductores."
                    />
                ) : (
                    <EmptyState
                        icon="notifications-outline"
                        title="Aún no tienes avisos"
                        description="Como invitado recibes avisos del viaje en que te vinculas. Con una cuenta también recibes avisos de tus líneas favoritas."
                        actionLabel="Vincularme a un vehículo"
                        onAction={() => router.push("/viaje/vincular")}
                    />
                )}
            </Screen>
        )
    }

    // Con key, al cambiar de cuenta se descarta la lista anterior.
    return <NotificationsContent key={owner} />
}

function NotificationsContent() {
    const { colors, spacing } = useTheme()
    const toast = useToast()
    const { user } = useAuth()
    const { link } = usePassengerTrip()
    const driverTrip = useDriverTrip()
    const notifications = useNotifications()
    const { audience } = notifications
    const isDriver = audience === "driver"
    const isAdmin = audience === "admin"
    const [filter, setFilter] = useState("all")
    // Avisos marcados como leídos desde esta pantalla, para verlos así sin volver a cargar la lista.
    const [readIds, setReadIds] = useState(() => new Set())
    const [markingAll, setMarkingAll] = useState(false)
    const firstFocus = useRef(true)

    const list = usePagedList(
        ({ page, signal }) =>
            notifications.list({ page, limit: PAGE_SIZE, unreadOnly: filter === "unread", signal }),
        [filter]
    )
    const reloadList = list.refresh

    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false
                return
            }
            reloadList()
        }, [reloadList])
    )

    const activeTripId = (isDriver ? driverTrip.trip?.id : link?.trip.id) ?? null
    const targetOf = (notification) => notificationTarget(notification, { audience, activeTripId })
    const { unreadCount } = notifications
    // Llegaron avisos después de cargar la lista (la cantidad sin leer se consulta cada cierto tiempo).
    // Se descuentan los leídos desde esta pantalla que la lista cargada aún muestra como no leídos.
    const readHere = list.items.filter((item) => !item.read && readIds.has(item.id)).length
    const listedUnread = list.meta ? Math.max(0, list.meta.unreadCount - readHere) : unreadCount
    const hasNew = !list.loading && unreadCount > listedUnread

    const open = (notification) => {
        const read = notification.read || readIds.has(notification.id)

        if (!read) {
            setReadIds((current) => new Set(current).add(notification.id))
            notifications.markRead(notification.id).catch(() => {})
        }

        const target = targetOf(notification)
        if (target) router.push(target)
    }

    const markAll = async () => {
        setMarkingAll(true)

        try {
            const response = await notifications.markAllRead()
            toast.success(response.message)
            setReadIds(new Set())
            reloadList()
        } catch (requestError) {
            toast.error(requestError.message)
        } finally {
            setMarkingAll(false)
        }
    }

    const header = (
        <View style={styles.header}>
            <ScreenHeader title="Avisos" fallback={fallbacks[audience] ?? "/"} />
            <View style={styles.intro}>
                <AppText variant="title" accessibilityRole="header">
                    {titles[audience] ?? "Tus avisos"}
                </AppText>
                <AppText variant="caption" tone="muted">
                    {unreadCount ? unreadLabel(unreadCount) : "Estás al día."}
                </AppText>
            </View>

            <Segmented options={filters} value={filter} onChange={setFilter} accessibilityLabel="Avisos a mostrar" />

            {hasNew && (
                <Notice tone="info" title="Tienes avisos nuevos">
                    <Button title="Ver avisos nuevos" size="sm" variant="secondary" icon="refresh" onPress={reloadList} />
                </Notice>
            )}

            {isAdmin && (
                <Notice tone="info">
                    Todos los administradores ven los mismos avisos. Marcar uno como leído no resuelve la incidencia ni
                    cambia el estado del vehículo o del turno. Los avisos vigentes siguen pendientes de revisión.
                </Notice>
            )}

            {!user && (
                <Notice tone="info">
                    Como invitado recibes avisos de tu viaje. Con una cuenta también recibes avisos de tus líneas favoritas.
                </Notice>
            )}

            <View style={styles.actions}>
                {unreadCount > 0 && (
                    <Button
                        title="Marcar todos como leídos"
                        variant="ghost"
                        size="sm"
                        icon="checkmark-done-outline"
                        onPress={markAll}
                        loading={markingAll}
                    />
                )}
                {user && audience === "passenger" && (
                    <Button
                        title="Elegir qué avisos recibir"
                        variant="ghost"
                        size="sm"
                        icon="options-outline"
                        onPress={() => router.push("/cuenta/preferencias")}
                    />
                )}
            </View>
        </View>
    )

    return (
        <SafeAreaView edges={["top"]} style={[styles.fill, { backgroundColor: colors.background, paddingTop: spacing.xs }]}>
            <PagedList
                list={list}
                header={header}
                renderItem={({ item }) => (
                    <NotificationCard
                        notification={item}
                        read={item.read || readIds.has(item.id)}
                        hasTarget={Boolean(targetOf(item))}
                        subjects={isAdmin ? notificationSubjects(item) : null}
                        onPress={() => open(item)}
                    />
                )}
                loadingLabel="Cargando los avisos"
                emptyIcon="notifications-outline"
                emptyTitle={filter === "unread" ? "No tienes avisos sin leer" : "Aún no tienes avisos"}
                emptyDescription={filter === "unread" ? "Los avisos nuevos aparecerán aquí." : emptyDescriptions[audience]}
            />
        </SafeAreaView>
    )
}

const styles = StyleSheet.create({
    fill: {
        flex: 1
    },
    header: {
        gap: 12,
        marginBottom: 16
    },
    intro: {
        gap: 4
    },
    actions: {
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 4
    }
})
