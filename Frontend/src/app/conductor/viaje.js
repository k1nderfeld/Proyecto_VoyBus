import { useEffect, useState } from "react"
import { StyleSheet, View } from "react-native"
import { router } from "expo-router"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "../../components/AppText"
import { Badge } from "../../components/Badge"
import { Button } from "../../components/Button"
import { Card } from "../../components/Card"
import { LineBadge } from "../../components/LineBadge"
import { LocationNotice } from "../../components/LocationNotice"
import { NetworkMap } from "../../components/NetworkMap"
import { NotificationBell } from "../../components/NotificationBell"
import { PendingStopList } from "../../components/PendingStopList"
import { RequireAuth } from "../../components/RequireAuth"
import { Screen } from "../../components/Screen"
import { ScreenHeader } from "../../components/ScreenHeader"
import { EmptyState, Loader, Notice } from "../../components/States"
import { StopAlertBanner } from "../../components/StopAlertBanner"
import { TripStopList } from "../../components/TripStopList"
import { LOCATION_STALE_SECONDS, useDriverTrip } from "../../context/DriverTripContext"
import { useStopAlerts } from "../../context/StopAlertsContext"
import { useTheme } from "../../context/ThemeContext"
import { useToast } from "../../context/ToastContext"
import { confirmAction } from "../../lib/confirm"
import { formatRelative, formatTime } from "../../lib/format"

const CLOCK_INTERVAL_MS = 5000

// Viaje en curso del conductor (VEH-01): mapa con el recorrido y la posición del vehículo, avance,
// estado del envío de la ubicación y botón para finalizar el viaje.
// Incluye las paradas solicitadas por los pasajeros y el aviso de cada nueva solicitud (VEH-02).
export default function TripScreen() {
    return (
        <RequireAuth driverOnly title="Viaje en curso" fallback="/turno">
            <TripContent />
        </RequireAuth>
    )
}

function TripContent() {
    const toast = useToast()
    const { trip, loading, refresh, finishTrip, sync, locationError, retryLocation } = useDriverTrip()
    const alerts = useStopAlerts()
    const [finishing, setFinishing] = useState(false)
    const [refreshing, setRefreshing] = useState(false)

    const reload = async () => {
        setRefreshing(true)
        await refresh()
        setRefreshing(false)
    }

    if (loading) {
        return (
            <Screen>
                <ScreenHeader title="Viaje en curso" fallback="/turno" />
                <Loader label="Cargando tu viaje" />
            </Screen>
        )
    }

    if (!trip) {
        return (
            <Screen refreshing={refreshing} onRefresh={reload}>
                <ScreenHeader title="Viaje en curso" fallback="/turno" />
                <EmptyState
                    icon="bus-outline"
                    title="No tienes un viaje en curso"
                    description="Inicia el siguiente viaje de tu turno desde la pestaña Turno."
                    actionLabel="Ver mi turno"
                    onAction={() => router.dismissTo("/turno")}
                />
            </Screen>
        )
    }

    const finish = async () => {
        const confirmed = await confirmAction({
            title: "Finalizar viaje",
            message:
                "Se registrará la hora de término y dejará de compartirse tu ubicación. Los pasajeros vinculados a este viaje quedarán desvinculados.",
            confirmLabel: "Finalizar",
            destructive: true
        })

        if (!confirmed) return

        setFinishing(true)

        try {
            const response = await finishTrip()
            toast.success(response.message)
            router.dismissTo("/turno")
        } catch (error) {
            toast.error(error.message)
        } finally {
            setFinishing(false)
        }
    }

    const { line, route, vehicle, progress } = trip
    const requestCounts = new Map(alerts.pending.map((item) => [item.position, item.requestCount]))

    return (
        <View style={styles.screen}>
            <Screen refreshing={refreshing} onRefresh={reload}>
                <ScreenHeader title="Viaje en curso" fallback="/turno" action={<NotificationBell />} />

                <View style={styles.intro}>
                    <AppText variant="overline" tone="primary">
                        {`En curso desde las ${formatTime(trip.startedAt)}`}
                    </AppText>
                    <AppText variant="title" accessibilityRole="header">
                        {line.name}
                    </AppText>
                    <View style={styles.row}>
                        <LineBadge code={line.code} color={line.color} />
                        <View style={styles.flex}>
                            <AppText variant="label">{`${route.directionLabel} · ${route.name}`}</AppText>
                            <AppText variant="caption" tone="muted">
                                {`${vehicle.code} · Patente ${vehicle.plate}`}
                            </AppText>
                        </View>
                    </View>
                </View>

                {locationError ? (
                    <LocationNotice title="No se está compartiendo tu ubicación" message={locationError} onRetry={retryLocation} />
                ) : (
                    <LocationStatus location={trip.location} sync={sync} />
                )}

                <Card>
                    <View style={styles.cardHeader}>
                        <AppText variant="subtitle">Paradas solicitadas</AppText>
                        {alerts.totalRequests > 0 && (
                            <Badge
                                label={alerts.totalRequests === 1 ? "1 solicitud" : `${alerts.totalRequests} solicitudes`}
                                tone="warning"
                            />
                        )}
                    </View>
                    {alerts.loaded ? (
                        <PendingStopList pending={alerts.pending} />
                    ) : (
                        <AppText variant="caption" tone="muted">
                            Consultando las solicitudes de los pasajeros…
                        </AppText>
                    )}
                    {alerts.error && (
                        <AppText variant="caption" tone="warning">
                            No se pudieron actualizar las solicitudes. Se volverá a intentar en unos segundos.
                        </AppText>
                    )}
                </Card>

                <TripMap trip={trip} pending={alerts.pending} />

                <ProgressCard progress={progress} color={line.color} />

                <Card>
                    <AppText variant="subtitle">Paraderos del recorrido</AppText>
                    <TripStopList
                        stops={trip.stops}
                        lastStopPosition={progress.lastStopPosition}
                        color={line.color}
                        requestCounts={requestCounts}
                    />
                </Card>

                <Button title="Finalizar viaje" icon="stop-circle-outline" variant="danger" onPress={finish} loading={finishing} />
            </Screen>
            <StopAlertBanner alert={alerts.latestAlert} onDismiss={alerts.dismissAlert} />
        </View>
    )
}

// Hora actual que se actualiza cada pocos segundos, para saber si la ubicación quedó atrasada.
function useClock() {
    const [now, setNow] = useState(() => Date.now())

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), CLOCK_INTERVAL_MS)
        return () => clearInterval(timer)
    }, [])

    return now
}

// Si no llegan ubicaciones nuevas se muestra la última con su hora, indicando que está atrasada (VEH-01).
function LocationStatus({ location, sync }) {
    const { colors } = useTheme()
    const now = useClock()
    const updatedAt = location?.updatedAt ? new Date(location.updatedAt).getTime() : null
    const stale = !updatedAt || (now - updatedAt) / 1000 > LOCATION_STALE_SECONDS
    const tone = stale ? "warning" : "success"

    let detail = null
    if (sync.offline) {
        detail = `Sin conexión. ${sync.pending === 1 ? "1 ubicación se enviará" : `${sync.pending} ubicaciones se enviarán`} al recuperarla.`
    } else if (stale) {
        detail = "La ubicación no se ha actualizado recientemente. Se muestra la última posición conocida."
    }

    return (
        <Card>
            <View style={styles.row}>
                <View style={[styles.statusIcon, { backgroundColor: colors[`${tone}Soft`] }]}>
                    <Ionicons name={stale ? "warning-outline" : "radio-outline"} size={20} color={colors[tone]} />
                </View>
                <View style={styles.flex}>
                    <AppText variant="label" tone={tone} accessibilityLiveRegion="polite">
                        {stale ? "Ubicación atrasada" : "Compartiendo tu ubicación"}
                    </AppText>
                    <AppText variant="caption" tone="muted">
                        {updatedAt
                            ? `Última actualización a las ${formatTime(updatedAt)} (${formatRelative(updatedAt)})`
                            : "Aún no se recibe la ubicación del teléfono."}
                    </AppText>
                </View>
            </View>
            {detail && (
                <AppText variant="caption" tone="soft">
                    {detail}
                </AppText>
            )}
        </Card>
    )
}

// Además del vehículo y el próximo paradero, se marcan los paraderos con paradas solicitadas (VEH-02).
function TripMap({ trip, pending }) {
    const { colors } = useTheme()
    const { location, progress, vehicle } = trip
    const nextStop = progress.nextStop

    const markers = pending.map((item) => ({
        id: `request-${item.stop.id}`,
        latitude: item.stop.latitude,
        longitude: item.stop.longitude,
        title: `Parada solicitada: ${item.stop.name}`,
        description: item.requestCountLabel,
        color: colors.warning
    }))
    const nextStopRequested = pending.some((item) => item.isNext)

    if (nextStop && !nextStopRequested) {
        markers.push({
            id: "next-stop",
            latitude: nextStop.latitude,
            longitude: nextStop.longitude,
            title: `Próximo paradero: ${nextStop.name}`,
            description: nextStop.code,
            color: colors.accent
        })
    }
    if (location) {
        markers.push({
            id: "vehicle",
            latitude: location.latitude,
            longitude: location.longitude,
            title: `${vehicle.code} · Tu posición`,
            description: `Actualizada a las ${formatTime(location.updatedAt)}`,
            color: colors.primary
        })
    }

    return (
        <NetworkMap
            style={styles.map}
            fitToPoints
            fitKey={trip.id}
            path={trip.stops.map((stop) => ({ latitude: stop.latitude, longitude: stop.longitude }))}
            pathColor={trip.line.color}
            markers={markers}
        />
    )
}

function ProgressCard({ progress, color }) {
    const { colors, radius } = useTheme()
    const ratio = progress.totalStops ? progress.passedStops / progress.totalStops : 0

    return (
        <Card>
            {progress.nextStop ? (
                <View style={styles.flex}>
                    <AppText variant="caption" tone="muted">
                        Próximo paradero
                    </AppText>
                    <AppText variant="subtitle">{progress.nextStop.name}</AppText>
                    <AppText variant="caption" tone="muted">
                        {progress.nextStop.code}
                    </AppText>
                </View>
            ) : (
                <Notice tone="success" title="Llegaste al último paradero">
                    Finaliza el viaje para dejar de compartir tu ubicación.
                </Notice>
            )}

            <View
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: progress.totalStops, now: progress.passedStops }}
                style={[styles.track, { backgroundColor: colors.surfaceAlt, borderRadius: radius.pill }]}
            >
                <View style={[styles.fill, { width: `${Math.round(ratio * 100)}%`, backgroundColor: color, borderRadius: radius.pill }]} />
            </View>
            <AppText variant="caption" tone="muted">
                {`${progress.passedStops} de ${progress.totalStops} paraderos superados`}
            </AppText>
        </Card>
    )
}

const styles = StyleSheet.create({
    screen: {
        flex: 1
    },
    intro: {
        gap: 8
    },
    cardHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12
    },
    flex: {
        flex: 1,
        gap: 2
    },
    statusIcon: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: "center",
        justifyContent: "center"
    },
    map: {
        height: 280
    },
    track: {
        height: 8,
        overflow: "hidden"
    },
    fill: {
        height: "100%"
    }
})
