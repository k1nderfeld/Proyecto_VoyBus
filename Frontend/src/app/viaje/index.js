import { useCallback, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"
import { router, useFocusEffect } from "expo-router"
import { api, queryString } from "../../api/client"
import { AppText } from "../../components/AppText"
import { Button } from "../../components/Button"
import { Fact } from "../../components/Fact"
import { Screen } from "../../components/Screen"
import { ScreenHeader } from "../../components/ScreenHeader"
import { EmptyState, Loader, Notice } from "../../components/States"
import { StopRequestCard } from "../../components/StopRequestCard"
import { TripVehicleCard } from "../../components/TripVehicleCard"
import { useAuth } from "../../context/AuthContext"
import { usePassengerTrip } from "../../context/PassengerTripContext"
import { useToast } from "../../context/ToastContext"
import { usePolledData } from "../../hooks/usePolledData"
import { confirmAction } from "../../lib/confirm"
import { formatRelative, formatTime, methodLabel } from "../../lib/format"

// Cada cuánto se consulta la solicitud de parada pendiente mientras la pantalla está abierta.
const STOP_REQUEST_REFRESH_MS = 20000

// Viaje del pasajero (VIA-01): el vehículo al que está vinculado, su línea y su sentido. La vinculación
// termina cuando el pasajero se desvincula o cuando el vehículo finaliza su viaje. Desde aquí elige su
// paradero de destino y gestiona su solicitud de parada (VIA-02).
export default function PassengerTripScreen() {
    const { user } = useAuth()
    const toast = useToast()
    const {
        enabled,
        loading,
        link,
        endedLink,
        error,
        guestParams,
        refresh,
        unlink,
        cancelStopRequest,
        dismissEnded
    } = usePassengerTrip()
    const [refreshing, setRefreshing] = useState(false)
    const [unlinking, setUnlinking] = useState(false)
    const [cancelling, setCancelling] = useState(false)
    const firstFocus = useRef(true)
    const linkId = link?.id ?? null

    // Solicitud de parada pendiente (VIA-02); sin vinculación no se consulta.
    const stopRequest = usePolledData(
        ({ signal }) =>
            linkId
                ? api
                    .get(`/trips/links/active/stop-requests${queryString(guestParams)}`, { signal })
                    .then((response) => response.data)
                    .catch((requestError) => {
                        // 404: la vinculación terminó (por ejemplo, el vehículo finalizó su viaje).
                        if (requestError.status === 404) refresh()
                        throw requestError
                    })
                : null,
        STOP_REQUEST_REFRESH_MS,
        [linkId]
    )
    const reloadStopRequest = stopRequest.reload

    // Al volver a la pantalla se revisa si el viaje del vehículo sigue en curso.
    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false
                return
            }
            refresh()
            reloadStopRequest()
        }, [refresh, reloadStopRequest])
    )

    const pullToRefresh = async () => {
        setRefreshing(true)
        reloadStopRequest()
        await refresh()
        setRefreshing(false)
    }

    const cancelRequest = async () => {
        const confirmed = await confirmAction({
            title: "Cancelar solicitud",
            message: `El conductor dejará de ver tu aviso para bajar en ${stopRequest.data.stop.name}.`,
            confirmLabel: "Cancelar solicitud",
            destructive: true
        })

        if (!confirmed) return

        setCancelling(true)

        try {
            const response = await cancelStopRequest()
            toast.success(response.message)
        } catch (requestError) {
            toast.error(requestError.message)
        } finally {
            setCancelling(false)
            reloadStopRequest()
        }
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

            {stopRequest.loading ? (
                <Loader label="Revisando tu solicitud de parada" />
            ) : stopRequest.error && !stopRequest.data ? (
                <Notice tone="warning" title="No pudimos revisar tu solicitud de parada">
                    {stopRequest.error}
                </Notice>
            ) : (
                <StopRequestCard
                    request={stopRequest.data}
                    onChoose={() => router.push("/viaje/destino")}
                    onCancel={cancelRequest}
                    cancelling={cancelling}
                />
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
