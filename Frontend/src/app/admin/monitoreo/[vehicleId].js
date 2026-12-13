import { StyleSheet, View } from "react-native"
import { router, useLocalSearchParams } from "expo-router"
import { AppText } from "../../../components/AppText"
import { Badge } from "../../../components/Badge"
import { Button } from "../../../components/Button"
import { Card } from "../../../components/Card"
import { Fact } from "../../../components/Fact"
import { IncidentCard } from "../../../components/IncidentCard"
import { LineBadge } from "../../../components/LineBadge"
import { NetworkMap } from "../../../components/NetworkMap"
import { PendingStopList } from "../../../components/PendingStopList"
import { RequireAuth } from "../../../components/RequireAuth"
import { Screen } from "../../../components/Screen"
import { ScreenHeader } from "../../../components/ScreenHeader"
import { ShiftTripsCard } from "../../../components/ShiftSections"
import { EmptyState, ErrorState, Loader, Notice } from "../../../components/States"
import { useTheme } from "../../../context/ThemeContext"
import { useApiData } from "../../../hooks/useApiData"
import { usePolledData } from "../../../hooks/usePolledData"
import { api } from "../../../api/client"
import { complianceTone, formatTimeRange, shiftStatusTone, vehicleStatusTone } from "../../../lib/driver"
import { formatTime } from "../../../lib/format"
import { MONITORING_REFRESH_MS, locationStatus, vehicleMarker } from "../../../lib/monitoring"

// Estado de un vehículo en circulación (ADM-04): su ubicación sobre el recorrido, el avance del viaje,
// las paradas solicitadas, el conductor, el turno y las incidencias. Se actualiza solo cada pocos segundos.
export default function MonitoringVehicleScreen() {
    return (
        <RequireAuth adminOnly title="Estado del vehículo" fallback="/admin/monitoreo">
            <MonitoringVehicleContent />
        </RequireAuth>
    )
}

function MonitoringVehicleContent() {
    const { vehicleId } = useLocalSearchParams()
    const state = usePolledData(
        ({ signal }) => api.get(`/admin/monitoring/vehicles/${vehicleId}`, { signal }).then((response) => response.data),
        MONITORING_REFRESH_MS,
        [vehicleId]
    )
    const data = state.data

    if (!data) {
        return (
            <Screen>
                <ScreenHeader title="Estado del vehículo" fallback="/admin/monitoreo" />
                {state.error ? (
                    /no encontramos/i.test(state.error) ? (
                        <EmptyState icon="bus-outline" title="No encontramos este vehículo" description="Puede que haya sido eliminado." />
                    ) : (
                        <ErrorState message={state.error} onRetry={state.reload} />
                    )
                ) : (
                    <Loader label="Cargando el estado del vehículo" />
                )}
            </Screen>
        )
    }

    const { vehicle, trip, driver, shift } = data

    return (
        <Screen refreshing={false} onRefresh={state.reload}>
            <ScreenHeader title="Estado del vehículo" fallback="/admin/monitoreo" />

            <View style={styles.intro}>
                <AppText variant="title" accessibilityRole="header">
                    {vehicle.code}
                </AppText>
                <AppText variant="caption" tone="muted">
                    {`Patente ${vehicle.plate} · ${vehicle.capacity} pasajeros`}
                </AppText>
                <View style={styles.badges}>
                    <Badge label={data.inCirculation ? "En circulación" : "Sin viaje en curso"} tone={data.inCirculation ? "success" : "neutral"} />
                    <Badge label={vehicle.statusLabel} tone={vehicleStatusTone(vehicle.status)} />
                    {!vehicle.enabled && <Badge label="Deshabilitado" tone="neutral" />}
                </View>
                <AppText variant="caption" tone="muted">
                    {`Actualizado a las ${formatTime(state.receivedAt)}.`}
                </AppText>
            </View>

            {state.error && (
                <Notice tone="danger" title="No se pudo actualizar">
                    {`Se muestra la información de las ${formatTime(state.receivedAt)}. ${state.error}`}
                </Notice>
            )}

            {trip ? (
                <TripSection trip={trip} vehicle={vehicle} />
            ) : (
                <Notice tone="info">
                    {shift
                        ? "El conductor tiene un turno en curso, pero el vehículo no está realizando un viaje en este momento."
                        : "Este vehículo no está en circulación. Volverá a aparecer en el monitoreo cuando inicie un viaje."}
                </Notice>
            )}

            <Card>
                <AppText variant="subtitle">Conductor</AppText>
                {driver ? (
                    <>
                        <Fact icon="person-outline" label="Nombre" value={driver.name} />
                        {driver.driverCode && <Fact icon="id-card-outline" label="Código" value={driver.driverCode} />}
                        {driver.phone && <Fact icon="call-outline" label="Teléfono" value={driver.phone} />}
                        <Button
                            title="Ver conductor"
                            icon="person-outline"
                            variant="secondary"
                            size="sm"
                            onPress={() => router.push(`/admin/conductores/${driver.id}`)}
                        />
                    </>
                ) : (
                    <AppText variant="caption" tone="muted">
                        No hay un conductor asociado en este momento.
                    </AppText>
                )}
            </Card>

            {shift && <ShiftSection shift={shift} />}
            {shift && <ShiftTripsCard shift={shift} />}

            <Card>
                <View style={styles.cardHeader}>
                    <AppText variant="subtitle">Incidencias</AppText>
                    {data.openIncidentsCount > 0 && (
                        <Badge label={`${data.openIncidentsCount} abierta${data.openIncidentsCount === 1 ? "" : "s"}`} tone="warning" />
                    )}
                </View>
                {data.incidents.length ? (
                    data.incidents.map((incident) => <IncidentCard key={incident.id} incident={incident} compact showDriver />)
                ) : (
                    <AppText variant="caption" tone="muted">
                        No hay incidencias abiertas del vehículo ni reportadas en este turno.
                    </AppText>
                )}
            </Card>

            <Button
                title="Ver ficha del vehículo"
                icon="bus-outline"
                variant="ghost"
                onPress={() => router.push(`/admin/vehiculos/${vehicle.id}`)}
            />
        </Screen>
    )
}

// Viaje en curso: mapa con el recorrido, la última ubicación y los paraderos con paradas solicitadas.
function TripSection({ trip, vehicle }) {
    const { colors } = useTheme()
    const status = locationStatus(trip.location)
    const { progress } = trip

    // El recorrido no cambia durante el viaje: se carga una vez y no en cada actualización.
    const route = useApiData(
        ({ signal }) =>
            api.get(`/lines/${trip.line.id}/routes/${trip.route.id}`, { signal }).then((response) => response.data),
        [trip.line.id, trip.route.id]
    )
    const path = route.data?.stops ?? []

    const markers = [
        ...trip.pendingStops.map((item) => ({
            id: `stop-${item.stop.id}`,
            latitude: item.stop.latitude,
            longitude: item.stop.longitude,
            title: item.stop.name,
            description: item.requestCountLabel,
            color: colors.primary
        })),
        ...(trip.location ? [vehicleMarker({ ...trip, vehicle }, { colors, id: "vehicle" })] : [])
    ]

    const pending = trip.pendingStops.map((item) => ({
        ...item,
        isNext: item.position === progress?.nextStop?.position
    }))

    return (
        <>
            <NetworkMap
                style={styles.map}
                fitToPoints
                fitKey={`${trip.id}-${path.length}`}
                path={path}
                pathColor={trip.line.color}
                markers={markers}
            />
            <Notice tone={status.stale ? "warning" : "success"} title={status.badge}>
                {status.stale && trip.location
                    ? `${status.text}. Se muestra la última posición conocida; el viaje sigue en curso.`
                    : status.text}
            </Notice>

            <Card>
                <View style={styles.row}>
                    <LineBadge code={trip.line.code} color={trip.line.color} />
                    <View style={styles.flex}>
                        <AppText variant="subtitle">{trip.line.name}</AppText>
                        <AppText variant="caption" tone="muted">
                            {`${trip.route.name} · ${trip.route.directionLabel}`}
                        </AppText>
                    </View>
                </View>
                <Fact icon="play-outline" label="Inicio del viaje" value={formatTime(trip.startedAt)} />
                {progress && (
                    <Fact
                        icon="git-commit-outline"
                        label="Avance"
                        value={`${progress.passedStops} de ${progress.totalStops} paraderos superados`}
                    />
                )}
                {progress?.nextStop && <Fact icon="flag-outline" label="Próximo paradero" value={progress.nextStop.name} />}
            </Card>

            <Card>
                <AppText variant="subtitle">Paradas solicitadas</AppText>
                <PendingStopList pending={pending} />
            </Card>
        </>
    )
}

function ShiftSection({ shift }) {
    return (
        <Card>
            <View style={styles.cardHeader}>
                <AppText variant="subtitle">Turno</AppText>
                <Badge label={shift.statusLabel} tone={shiftStatusTone(shift.status)} />
            </View>
            <Fact icon="time-outline" label="Horario planificado" value={formatTimeRange(shift.plannedStartAt, shift.plannedEndAt)} />
            {shift.actualStartAt && <Fact icon="play-outline" label="Inicio registrado" value={formatTime(shift.actualStartAt)} />}
            <View style={styles.badges}>
                <Badge label={shift.compliance.start.statusLabel} tone={complianceTone(shift.compliance.start.status)} />
                {shift.compliance.lateTrips > 0 && (
                    <Badge
                        label={`${shift.compliance.lateTrips} viaje${shift.compliance.lateTrips === 1 ? "" : "s"} con atraso`}
                        tone="warning"
                    />
                )}
            </View>
            <Button
                title="Ver turno"
                icon="calendar-outline"
                variant="secondary"
                size="sm"
                onPress={() => router.push(`/admin/turnos/${shift.id}`)}
            />
        </Card>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 6
    },
    badges: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6
    },
    map: {
        height: 300
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10
    },
    flex: {
        flex: 1,
        gap: 2
    },
    cardHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10
    }
})
