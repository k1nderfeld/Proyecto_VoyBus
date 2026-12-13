import { useCallback, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"
import { router, useFocusEffect } from "expo-router"
import { AppText } from "../../components/AppText"
import { Button } from "../../components/Button"
import { Fact } from "../../components/Fact"
import { Screen } from "../../components/Screen"
import { ScreenHeader } from "../../components/ScreenHeader"
import { EmptyState, Loader, Notice } from "../../components/States"
import { TripVehicleCard } from "../../components/TripVehicleCard"
import { useAuth } from "../../context/AuthContext"
import { usePassengerTrip } from "../../context/PassengerTripContext"
import { useToast } from "../../context/ToastContext"
import { confirmAction } from "../../lib/confirm"
import { formatRelative, formatTime, methodLabel } from "../../lib/format"

// Viaje del pasajero (VIA-01): el vehículo al que está vinculado, su línea y su sentido. La vinculación
// termina cuando el pasajero se desvincula o cuando el vehículo finaliza su viaje.
export default function PassengerTripScreen() {
    const { user } = useAuth()
    const toast = useToast()
    const { enabled, loading, link, endedLink, error, refresh, unlink, dismissEnded } = usePassengerTrip()
    const [refreshing, setRefreshing] = useState(false)
    const [unlinking, setUnlinking] = useState(false)
    const firstFocus = useRef(true)

    // Al volver a la pantalla se revisa si el viaje del vehículo sigue en curso.
    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false
                return
            }
            refresh()
        }, [refresh])
    )

    const pullToRefresh = async () => {
        setRefreshing(true)
        await refresh()
        setRefreshing(false)
    }

    const finishLink = async () => {
        const confirmed = await confirmAction({
            title: "Terminar vinculación",
            message: `Dejarás de seguir el viaje del vehículo ${link.trip.vehicle.code}.`,
            confirmLabel: "Terminar",
            destructive: true
        })

        if (!confirmed) return

        setUnlinking(true)

        try {
            const response = await unlink()
            toast.success(response.message)
        } catch (requestError) {
            toast.error(requestError.message)
        } finally {
            setUnlinking(false)
        }
    }

    const header = <ScreenHeader title="Mi viaje" fallback="/" />

    if (!enabled) {
        return (
            <Screen>
                {header}
                <EmptyState
                    icon="bus-outline"
                    title="Solo para pasajeros"
                    description="El seguimiento del viaje es para pasajeros. Tu viaje como conductor está en la pestaña Turno."
                />
            </Screen>
        )
    }

    if (loading) {
        return (
            <Screen>
                {header}
                <Loader label="Cargando tu viaje" />
            </Screen>
        )
    }

    if (!link) {
        return (
            <Screen refreshing={refreshing} onRefresh={pullToRefresh}>
                {header}
                {endedLink && (
                    <Notice tone="info" title="Tu viaje terminó">
                        {`El vehículo ${endedLink.trip.vehicle.code} finalizó su viaje, así que tu vinculación terminó.`}
                    </Notice>
                )}
                <EmptyState
                    icon="bus-outline"
                    title="No estás vinculado a un vehículo"
                    description="Cuando subas a un bus, escanea su código QR o ingresa su código para seguir tu viaje."
                    actionLabel="Vincularme a un vehículo"
                    onAction={() => {
                        dismissEnded()
                        router.push("/viaje/vincular")
                    }}
                />
            </Screen>
        )
    }

    const { trip } = link

    return (
        <Screen refreshing={refreshing} onRefresh={pullToRefresh}>
            {header}

            <View style={styles.intro}>
                <AppText variant="overline" tone="primary">
                    Viaje en curso
                </AppText>
                <AppText variant="title" accessibilityRole="header">
                    {`Línea ${trip.line.code} · ${trip.route.directionLabel}`}
                </AppText>
            </View>

            {error && (
                <Notice tone="warning" title="Sin conexión">
                    No pudimos actualizar tu viaje. Te mostramos la última información conocida.
                </Notice>
            )}

            <TripVehicleCard vehicle={trip.vehicle} line={trip.line} route={trip.route}>
                <Fact
                    icon="time-outline"
                    label="Vinculado desde"
                    value={`${formatTime(link.linkedAt)} · ${methodLabel(link.method)}`}
                />
                <Fact
                    icon="location-outline"
                    label="Última ubicación del vehículo"
                    value={trip.lastPositionAt ? formatRelative(trip.lastPositionAt) : "Aún sin ubicación"}
                />
            </TripVehicleCard>

            {trip.line.notice && (
                <Notice tone="warning" title="Aviso de la línea">
                    {trip.line.notice}
                </Notice>
            )}

            {!user && (
                <Notice tone="info" title="Viajas como invitado">
                    Tu vinculación queda guardada solo en este teléfono. Con una cuenta, el viaje queda en tu historial.
                </Notice>
            )}

            <Button
                title="Terminar vinculación"
                variant="secondary"
                icon="log-out-outline"
                onPress={finishLink}
                loading={unlinking}
            />
        </Screen>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 4
    }
})
