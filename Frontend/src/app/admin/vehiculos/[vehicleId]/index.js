import { useCallback, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"
import { router, useFocusEffect, useLocalSearchParams } from "expo-router"
import { AppText } from "../../../../components/AppText"
import { Badge } from "../../../../components/Badge"
import { Button } from "../../../../components/Button"
import { Card } from "../../../../components/Card"
import { Fact } from "../../../../components/Fact"
import { IncidentCard } from "../../../../components/IncidentCard"
import { IncidentReviewButton } from "../../../../components/IncidentReviewButton"
import { RequireAuth } from "../../../../components/RequireAuth"
import { Screen } from "../../../../components/Screen"
import { ScreenHeader } from "../../../../components/ScreenHeader"
import { StatusChangeItem } from "../../../../components/StatusChangeItem"
import { EmptyState, ErrorState, Loader, Notice } from "../../../../components/States"
import { useTheme } from "../../../../context/ThemeContext"
import { useToast } from "../../../../context/ToastContext"
import { useApiData } from "../../../../hooks/useApiData"
import { api } from "../../../../api/client"
import { confirmAction } from "../../../../lib/confirm"
import { formatDate, formatTime } from "../../../../lib/format"
import { vehicleStatusTone } from "../../../../lib/driver"
import { directionLabels } from "../../../../lib/labels"

// Detalle de un vehículo (ADM-02): datos, estado operativo, viaje en curso, incidencias abiertas y últimos
// cambios de estado. Desde aquí se edita, se cambia el estado con su motivo, se revisan las incidencias y
// se habilita o deshabilita. Un vehículo deshabilitado no recibe turnos nuevos; no se puede deshabilitar
// con un turno o viaje en curso.
export default function VehicleDetailScreen() {
    return (
        <RequireAuth adminOnly title="Vehículo" fallback="/admin/vehiculos">
            <VehicleDetailContent />
        </RequireAuth>
    )
}

function VehicleDetailContent() {
    const { vehicleId } = useLocalSearchParams()
    const { colors } = useTheme()
    const toast = useToast()
    const [changingEnabled, setChangingEnabled] = useState(false)

    const vehicle = useApiData(
        ({ signal }) =>
            api
                .get(`/admin/vehicles/${vehicleId}`, { signal })
                .then((response) => response.data)
                .catch((error) => {
                    if (error.status === 404) return { missing: true }
                    throw error
                }),
        [vehicleId]
    )
    const reload = vehicle.reload
    const firstFocus = useRef(true)

    // Al volver desde la edición o el cambio de estado, el detalle se actualiza.
    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false
                return
            }
            reload()
        }, [reload])
    )

    const data = vehicle.data
    const header = <ScreenHeader title="Vehículo" fallback="/admin/vehiculos" />

    if (vehicle.loading && !data) {
        return (
            <Screen>
                {header}
                <Loader label="Cargando el vehículo" />
            </Screen>
        )
    }

    if (data?.missing) {
        return (
            <Screen>
                {header}
                <EmptyState
                    icon="bus-outline"
                    title="No encontramos ese vehículo"
                    description="Puede que el enlace no sea correcto."
                    actionLabel="Ver vehículos"
                    onAction={() => router.replace("/admin/vehiculos")}
                />
            </Screen>
        )
    }

    if (vehicle.error || !data) {
        return (
            <Screen>
                {header}
                <ErrorState message={vehicle.error} onRetry={reload} />
            </Screen>
        )
    }

    const toggleEnabled = async () => {
        if (data.enabled) {
            const confirmed = await confirmAction({
                title: "Deshabilitar vehículo",
                message: `${data.code} dejará de poder asignarse a turnos nuevos. Podrás habilitarlo de nuevo cuando quieras.`,
                confirmLabel: "Deshabilitar",
                destructive: true
            })
            if (!confirmed) return
        }

        setChangingEnabled(true)

        try {
            const response = await api.post(`/admin/vehicles/${data.id}/${data.enabled ? "disable" : "enable"}`)
            toast.success(response.message)
            reload()
        } catch (requestError) {
            toast.error(requestError.message)
        } finally {
            setChangingEnabled(false)
        }
    }

    const trip = data.currentTrip

    return (
        <Screen refreshing={vehicle.loading} onRefresh={reload}>
            {header}

            <View style={styles.intro}>
                <View style={styles.titleRow}>
                    <AppText variant="title" accessibilityRole="header" style={styles.flex}>
                        {data.code}
                    </AppText>
                    {!data.enabled && <Badge label="Deshabilitado" tone="neutral" />}
                </View>
                <AppText variant="caption" tone="muted">
                    {`Patente ${data.plate}`}
                </AppText>
            </View>

            {!data.enabled && (
                <Notice tone="warning" title="Vehículo deshabilitado">
                    No se puede asignar a turnos nuevos.
                </Notice>
            )}

            <Card>
                <AppText variant="subtitle">Estado operativo</AppText>
                <View style={styles.statusRow}>
                    <Badge label={data.statusLabel} tone={vehicleStatusTone(data.status)} />
                </View>
                <Button
                    title="Cambiar estado"
                    icon="swap-horizontal-outline"
                    variant="secondary"
                    onPress={() => router.push(`/admin/vehiculos/${data.id}/estado`)}
                />
            </Card>

            <Card>
                <Fact icon="people-outline" label="Capacidad" value={`${data.capacity} pasajeros`} />
                <Fact icon="calendar-outline" label="Registrado" value={formatDate(data.createdAt)} />
                <Button
                    title="Editar datos"
                    icon="create-outline"
                    variant="secondary"
                    onPress={() => router.push(`/admin/vehiculos/${data.id}/editar`)}
                />
            </Card>

            {trip && (
                <Card>
                    <AppText variant="subtitle">Viaje en curso</AppText>
                    <Fact
                        icon="navigate-outline"
                        label={`Línea ${trip.line.code} · ${directionLabels[trip.route.direction] ?? ""}`}
                        value={`${trip.route.name}, desde las ${formatTime(trip.startedAt)}`}
                    />
                    <Fact icon="person-outline" label="Conductor" value={`${trip.driver.name} · ${trip.driver.driverCode}`} />
                </Card>
            )}

            <View style={styles.section}>
                <AppText variant="subtitle">Incidencias abiertas</AppText>
                {data.openIncidents.length ? (
                    data.openIncidents.map((incident) => (
                        <IncidentCard key={incident.id} incident={incident} showDriver>
                            <IncidentReviewButton incident={incident} onChanged={reload} />
                        </IncidentCard>
                    ))
                ) : (
                    <AppText variant="caption" tone="muted">
                        No tiene incidencias abiertas.
                    </AppText>
                )}
            </View>

            <Card>
                <AppText variant="subtitle">Últimos cambios de estado</AppText>
                {data.recentStatusChanges.length ? (
                    data.recentStatusChanges.map((change, index) => (
                        <View key={change.id} style={index > 0 && [styles.divided, { borderTopColor: colors.border }]}>
                            <StatusChangeItem change={change} />
                        </View>
                    ))
                ) : (
                    <AppText variant="caption" tone="muted">
                        Aún no tiene cambios de estado registrados.
                    </AppText>
                )}
                <Button
                    title="Ver historial completo"
                    icon="time-outline"
                    variant="ghost"
                    onPress={() => router.push(`/admin/vehiculos/${data.id}/historial`)}
                />
            </Card>

            <Card>
                <AppText variant="subtitle">{data.enabled ? "Deshabilitar el vehículo" : "Habilitar el vehículo"}</AppText>
                <AppText variant="caption" tone="muted">
                    {data.enabled
                        ? trip
                            ? "Tiene un viaje en curso. Podrás deshabilitarlo cuando termine."
                            : "Deja de poder asignarse a turnos nuevos. Su historial se conserva."
                        : "Vuelve a poder asignarse a turnos."}
                </AppText>
                <Button
                    title={data.enabled ? "Deshabilitar vehículo" : "Habilitar vehículo"}
                    icon={data.enabled ? "remove-circle-outline" : "add-circle-outline"}
                    variant={data.enabled ? "danger" : "primary"}
                    onPress={toggleEnabled}
                    loading={changingEnabled}
                    disabled={data.enabled && Boolean(trip)}
                />
            </Card>
        </Screen>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 4
    },
    titleRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12
    },
    flex: {
        flex: 1
    },
    statusRow: {
        flexDirection: "row"
    },
    section: {
        gap: 12
    },
    divided: {
        paddingTop: 12,
        borderTopWidth: StyleSheet.hairlineWidth
    }
})
