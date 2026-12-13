import { useState } from "react"
import { StyleSheet, View } from "react-native"
import { router } from "expo-router"
import { api, queryString } from "../../api/client"
import { AppText } from "../../components/AppText"
import { Button } from "../../components/Button"
import { Card } from "../../components/Card"
import { DestinationStopList } from "../../components/DestinationStopList"
import { Screen } from "../../components/Screen"
import { ScreenHeader } from "../../components/ScreenHeader"
import { EmptyState, ErrorState, Loader, Notice } from "../../components/States"
import { usePassengerTrip } from "../../context/PassengerTripContext"
import { useToast } from "../../context/ToastContext"
import { usePolledData } from "../../hooks/usePolledData"

// Mientras el pasajero elige, el vehículo avanza: la lista se actualiza para no ofrecer paraderos superados.
const REFRESH_MS = 20000

const goToTrip = () => (router.canGoBack() ? router.back() : router.replace("/viaje"))

// Selección de destino y solicitud digital de parada (VIA-02). Muestra los paraderos que el vehículo
// aún no supera, en el orden del recorrido, y al presionar "Solicitar parada" guarda el aviso para el
// conductor. Si ya había una solicitud pendiente, elegir otro paradero la reemplaza.
export default function DestinationScreen() {
    const { enabled, loading, link, endedLink, dismissEnded } = usePassengerTrip()
    const header = <ScreenHeader title="Elegir mi paradero" fallback="/viaje" />

    if (!enabled) {
        return (
            <Screen>
                {header}
                <EmptyState
                    icon="bus-outline"
                    title="Solo para pasajeros"
                    description="La solicitud de parada es para pasajeros vinculados a un vehículo."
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
            <Screen>
                {header}
                {endedLink && (
                    <Notice tone="info" title="Tu viaje terminó">
                        {`El vehículo ${endedLink.trip.vehicle.code} finalizó su viaje, así que tu vinculación terminó.`}
                    </Notice>
                )}
                <EmptyState
                    icon="bus-outline"
                    title="No estás vinculado a un vehículo"
                    description="Para solicitar una parada, primero vincúlate al bus en que vas."
                    actionLabel="Vincularme a un vehículo"
                    onAction={() => {
                        dismissEnded()
                        router.replace("/viaje/vincular")
                    }}
                />
            </Screen>
        )
    }

    // Con key, al cambiar de vinculación se descarta la selección anterior.
    return <DestinationContent key={link.id} header={header} />
}

function DestinationContent({ header }) {
    const toast = useToast()
    const { link, guestParams, requestStop, refresh } = usePassengerTrip()
    const [selectedId, setSelectedId] = useState(null)
    const [sending, setSending] = useState(false)
    const [refreshing, setRefreshing] = useState(false)

    const destinations = usePolledData(
        ({ signal }) =>
            api
                .get(`/trips/links/active/destinations${queryString(guestParams)}`, { signal })
                .then((response) => response.data)
                .catch((requestError) => {
                    // 404: la vinculación terminó (por ejemplo, el vehículo finalizó su viaje).
                    if (requestError.status === 404) refresh()
                    throw requestError
                }),
        REFRESH_MS,
        [link.id]
    )
    const { reload } = destinations

    const data = destinations.data
    const stops = data?.destinations ?? []
    const currentStopId = data?.currentRequest?.stop?.id ?? null
    // Hasta que el pasajero elija, queda marcada la parada que ya había solicitado.
    const chosenId = selectedId ?? currentStopId
    const chosen = stops.find((stop) => stop.id === chosenId) ?? null
    // El paradero elegido desaparece de la lista si el vehículo lo superó mientras el pasajero decidía.
    const chosenPassed = selectedId !== null && !chosen && data !== null
    const alreadyRequested = chosen !== null && chosen.id === currentStopId

    const pullToRefresh = async () => {
        setRefreshing(true)
        reload()
        await refresh()
        setRefreshing(false)
    }

    const submit = async () => {
        setSending(true)

        try {
            const response = await requestStop(chosen.id)
            toast.success(response.message)
            goToTrip()
        } catch (requestError) {
            setSending(false)
            toast.error(requestError.message)

            // 409: el vehículo superó el paradero; 404: la vinculación ya no está activa.
            if (requestError.status === 409) {
                setSelectedId(null)
                reload()
            } else if (requestError.status === 404) {
                refresh()
            }
        }
    }

    const line = link.trip.line
    const footer =
        stops.length > 0 ? (
            <>
                <AppText variant="caption" tone={chosenPassed ? "danger" : "muted"} align="center">
                    {chosenPassed
                        ? "El bus ya pasó el paradero que elegiste. Elige uno más adelante."
                        : alreadyRequested
                            ? `Ya solicitaste bajar en ${chosen.name}.`
                            : chosen
                                ? `Bajarás en ${chosen.name}.`
                                : "Elige en la lista el paradero donde te bajas."}
                </AppText>
                <Button
                    title="Solicitar parada"
                    icon="hand-left-outline"
                    onPress={submit}
                    loading={sending}
                    disabled={!chosen || alreadyRequested}
                />
            </>
        ) : null

    let body

    if (!data && destinations.error) {
        body = <ErrorState message={destinations.error} onRetry={reload} />
    } else if (!data) {
        body = <Loader label="Cargando paraderos" />
    } else if (stops.length === 0) {
        body = (
            <EmptyState
                icon="flag-outline"
                title="No quedan paraderos por delante"
                description="El vehículo ya pasó por todos los paraderos de su recorrido."
            />
        )
    } else {
        body = (
            <>
                {data.currentRequest && (
                    <Notice tone="info" title="Ya tienes una parada solicitada">
                        {`Avisaste que bajas en ${data.currentRequest.stop.name}. Si eliges otro paradero, tu solicitud cambiará.`}
                    </Notice>
                )}
                {destinations.error && (
                    <Notice tone="warning" title="Sin conexión">
                        No pudimos actualizar los paraderos. Te mostramos la última información conocida.
                    </Notice>
                )}
                <Card style={styles.list}>
                    <DestinationStopList
                        stops={stops}
                        color={line.color}
                        selectedId={chosen?.id ?? null}
                        currentStopId={currentStopId}
                        onSelect={setSelectedId}
                    />
                </Card>
            </>
        )
    }

    return (
        <Screen refreshing={refreshing} onRefresh={pullToRefresh} footer={footer}>
            {header}
            <View style={styles.intro}>
                <AppText variant="title" accessibilityRole="header">
                    ¿Dónde te bajas?
                </AppText>
                <AppText variant="caption" tone="muted">
                    {`Línea ${line.code} · ${link.trip.route.directionLabel}. Solo aparecen los paraderos que el bus aún no pasa.`}
                </AppText>
            </View>
            {body}
        </Screen>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 4
    },
    list: {
        paddingHorizontal: 4,
        paddingVertical: 8
    }
})
