import { useCallback, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"
import { router, useFocusEffect } from "expo-router"
import { api, queryString } from "../../api/client"
import { AppText } from "../../components/AppText"
import { Button } from "../../components/Button"
import { Fact } from "../../components/Fact"
import { NotificationBell } from "../../components/NotificationBell"
import { Screen } from "../../components/Screen"
import { ScreenHeader } from "../../components/ScreenHeader"
import { EmptyState, Loader, Notice } from "../../components/States"
import { StopRequestCard } from "../../components/StopRequestCard"
import { TripVehicleCard } from "../../components/TripVehicleCard"
import { useAuth } from "../../context/AuthContext"
import { LOCATION_STALE_SECONDS } from "../../context/DriverTripContext"
import { usePassengerTrip } from "../../context/PassengerTripContext"
import { useToast } from "../../context/ToastContext"
import { usePolledData } from "../../hooks/usePolledData"
import { confirmAction } from "../../lib/confirm"
import { formatRelative, formatTime, methodLabel } from "../../lib/format"
import { isPendingRequest, locationDelaySeconds } from "../../lib/passengerTrip"

// Cada cuánto se actualiza el seguimiento de la solicitud mientras la pantalla está abierta (VIA-03).
const TRACKING_REFRESH_MS = 10000

// Viaje del pasajero (VIA-01): el vehículo al que está vinculado, su línea y su sentido. La vinculación
// termina cuando el pasajero se desvincula o cuando el vehículo finaliza su viaje. Desde aquí elige su
// paradero de destino y gestiona su solicitud de parada (VIA-02), y sigue el estado del aviso enviado al
// conductor, que se actualiza solo durante el recorrido (VIA-03).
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
    // Última solicitud conocida de cada vinculación, para explicar qué pasó con ella si el viaje termina.
    const [lastRequest, setLastRequest] = useState(null)
    const firstFocus = useRef(true)
    const linkId = link?.id ?? null

    // Seguimiento de la solicitud (VIA-03); sin vinculación no se consulta.
    const tracking = usePolledData(
        ({ signal }) =>
            linkId
                ? api
                    .get(`/trips/links/active/tracking${queryString(guestParams)}`, { signal })
                    .then((response) => {
                        const { request } = response.data
                        setLastRequest((previous) =>
                            previous?.linkId === linkId &&
                            previous.request?.id === request?.id &&
                            previous.request?.status === request?.status
                                ? previous
                                : { linkId, request }
                        )
                        return response.data
                    })
                    .catch((requestError) => {
                        // 404: la vinculación terminó (por ejemplo, el vehículo finalizó su viaje).
                        if (requestError.status === 404) refresh()
                        throw requestError
                    })
                : null,
        TRACKING_REFRESH_MS,
        [linkId]
    )
    const reloadTracking = tracking.reload

    // Al volver a la pantalla se revisa si el viaje del vehículo sigue en curso.
    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false
                return
            }
            refresh()
            reloadTracking()
        }, [refresh, reloadTracking])
    )

    const pullToRefresh = async () => {
        setRefreshing(true)
        reloadTracking()
        await refresh()
        setRefreshing(false)
    }

    const cancelRequest = async () => {
        const confirmed = await confirmAction({
            title: "Cancelar solicitud",
            message: `El conductor dejará de ver tu aviso para bajar en ${tracking.data.request.stop.name}.`,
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
            reloadTracking()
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

    const header = <ScreenHeader title="Mi viaje" fallback="/" action={<NotificationBell />} />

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
        // Al finalizar el viaje, el backend cierra la solicitud pendiente con ese motivo.
        const closedRequest =
            endedLink && lastRequest?.linkId === endedLink.id && isPendingRequest(lastRequest.request)
                ? lastRequest.request
                : null

        return (
            <Screen refreshing={refreshing} onRefresh={pullToRefresh}>
                {header}
                {endedLink && (
                    <Notice tone="info" title="Tu viaje terminó">
                        {`El vehículo ${endedLink.trip.vehicle.code} finalizó su viaje, así que tu vinculación terminó.` +
                            (closedRequest
                                ? ` Tu solicitud para bajar en ${closedRequest.stop.name} quedó cerrada por ese motivo.`
                                : "")}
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
    const data = tracking.data
    const lastPositionAt = data?.trip.lastPositionAt ?? trip.lastPositionAt
    const delay = locationDelaySeconds(data)
    // Sin ubicaciones nuevas, el estado mostrado es el último conocido (RNF-12).
    const stale = data !== null && (delay === null || delay > LOCATION_STALE_SECONDS)
    const offline = Boolean(error || (tracking.error && data))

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

            {offline ? (
                <Notice tone="warning" title="Sin conexión">
                    {tracking.receivedAt
                        ? `No pudimos actualizar tu viaje. Te mostramos el último estado conocido, de las ${formatTime(tracking.receivedAt)}.`
                        : "No pudimos actualizar tu viaje. Te mostramos la última información conocida."}
                </Notice>
            ) : (
                stale && (
                    <Notice tone="warning" title="Información atrasada">
                        {lastPositionAt
                            ? `El vehículo no informa su ubicación desde las ${formatTime(lastPositionAt)}. El estado de tu viaje puede no estar al día.`
                            : "El vehículo aún no informa su ubicación. El estado de tu viaje puede no estar al día."}
                    </Notice>
                )
            )}

            {tracking.loading ? (
                <Loader label="Revisando tu solicitud de parada" />
            ) : tracking.error && !data ? (
                <Notice tone="warning" title="No pudimos revisar tu solicitud de parada">
                    {tracking.error}
                </Notice>
            ) : (
                <StopRequestCard
                    tracking={data}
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
                    value={
                        lastPositionAt
                            ? `${formatTime(lastPositionAt)} · ${formatRelative(lastPositionAt)}`
                            : "Aún sin ubicación"
                    }
                />
                {data && (
                    <Fact
                        icon="git-network-outline"
                        label="Avance del recorrido"
                        value={`${data.progress.passedStops} de ${data.progress.totalStops} paraderos superados`}
                    />
                )}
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
