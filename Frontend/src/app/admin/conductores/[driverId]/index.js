import { useCallback, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"
import { router, useFocusEffect, useLocalSearchParams } from "expo-router"
import { AppText } from "../../../../components/AppText"
import { Badge } from "../../../../components/Badge"
import { Button } from "../../../../components/Button"
import { Card } from "../../../../components/Card"
import { Fact } from "../../../../components/Fact"
import { IncidentCard } from "../../../../components/IncidentCard"
import { RequireAuth } from "../../../../components/RequireAuth"
import { Screen } from "../../../../components/Screen"
import { ScreenHeader } from "../../../../components/ScreenHeader"
import { EmptyState, ErrorState, Loader, Notice } from "../../../../components/States"
import { useToast } from "../../../../context/ToastContext"
import { useApiData } from "../../../../hooks/useApiData"
import { api } from "../../../../api/client"
import { confirmAction } from "../../../../lib/confirm"
import { formatDate, formatTime } from "../../../../lib/format"
import { formatTimeRange } from "../../../../lib/driver"
import { directionLabels } from "../../../../lib/labels"
import { driverStatusTone } from "../../../../lib/admin"

// Detalle de un conductor (ADM-02): datos y contacto, estado de la cuenta, turno o viaje en curso e
// incidencias recientes. Desde aquí se edita, se habilita o se deshabilita. Un conductor deshabilitado no
// puede iniciar sesión ni recibir turnos; no se puede deshabilitar con un turno o viaje en curso.
export default function DriverDetailScreen() {
    return (
        <RequireAuth adminOnly title="Conductor" fallback="/admin/conductores">
            <DriverDetailContent />
        </RequireAuth>
    )
}

function DriverDetailContent() {
    const { driverId } = useLocalSearchParams()
    const toast = useToast()
    const [changingStatus, setChangingStatus] = useState(false)

    const driver = useApiData(
        ({ signal }) =>
            api
                .get(`/admin/drivers/${driverId}`, { signal })
                .then((response) => response.data)
                .catch((error) => {
                    if (error.status === 404) return { missing: true }
                    throw error
                }),
        [driverId]
    )
    const reload = driver.reload
    const firstFocus = useRef(true)

    // Al volver desde la edición, el detalle se actualiza.
    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false
                return
            }
            reload()
        }, [reload])
    )

    const data = driver.data
    const header = <ScreenHeader title="Conductor" fallback="/admin/conductores" />

    if (driver.loading && !data) {
        return (
            <Screen>
                {header}
                <Loader label="Cargando el conductor" />
            </Screen>
        )
    }

    if (data?.missing) {
        return (
            <Screen>
                {header}
                <EmptyState
                    icon="person-outline"
                    title="No encontramos ese conductor"
                    description="Puede que el enlace no sea correcto."
                    actionLabel="Ver conductores"
                    onAction={() => router.replace("/admin/conductores")}
                />
            </Screen>
        )
    }

    if (driver.error || !data) {
        return (
            <Screen>
                {header}
                <ErrorState message={driver.error} onRetry={reload} />
            </Screen>
        )
    }

    const enabled = data.status === "active"
    const busy = Boolean(data.currentShift || data.currentTrip)

    const toggleStatus = async () => {
        if (enabled) {
            const confirmed = await confirmAction({
                title: "Deshabilitar conductor",
                message: `${data.name} no podrá iniciar sesión ni recibir turnos nuevos, y se cerrarán sus sesiones abiertas. Podrás volver a habilitar la cuenta cuando quieras.`,
                confirmLabel: "Deshabilitar",
                destructive: true
            })
            if (!confirmed) return
        }

        setChangingStatus(true)

        try {
            const response = await api.post(`/admin/drivers/${data.id}/${enabled ? "disable" : "enable"}`)
            toast.success(response.message)
            reload()
        } catch (requestError) {
            toast.error(requestError.message)
        } finally {
            setChangingStatus(false)
        }
    }

    return (
        <Screen refreshing={driver.loading} onRefresh={reload}>
            {header}

            <View style={styles.intro}>
                <View style={styles.titleRow}>
                    <AppText variant="title" accessibilityRole="header" style={styles.flex}>
                        {data.name}
                    </AppText>
                    <Badge label={data.statusLabel} tone={driverStatusTone(data.status)} />
                </View>
                <AppText variant="caption" tone="muted">
                    {`Identificador ${data.driverCode}`}
                </AppText>
            </View>

            {!enabled && (
                <Notice tone="warning" title="Cuenta deshabilitada">
                    No puede iniciar sesión ni recibir turnos nuevos.
                </Notice>
            )}

            <Card>
                <Fact icon="mail-outline" label="Correo electrónico" value={data.email || "Sin correo"} />
                <Fact icon="call-outline" label="Teléfono" value={data.phone || "Sin teléfono"} />
                <Fact icon="calendar-outline" label="Registrado" value={formatDate(data.createdAt)} />
                <Button
                    title="Editar datos"
                    icon="create-outline"
                    variant="secondary"
                    onPress={() => router.push(`/admin/conductores/${data.id}/editar`)}
                />
            </Card>

            {(data.currentShift || data.currentTrip) && (
                <Card>
                    <AppText variant="subtitle">En operación</AppText>
                    {data.currentShift && (
                        <Fact
                            icon="briefcase-outline"
                            label="Turno en curso"
                            value={`${formatTimeRange(data.currentShift.plannedStartAt, data.currentShift.plannedEndAt)} · ${data.currentShift.vehicle.code}`}
                        />
                    )}
                    {data.currentTrip && (
                        <Fact
                            icon="navigate-outline"
                            label="Viaje en curso"
                            value={`Línea ${data.currentTrip.line.code} · ${directionLabels[data.currentTrip.route.direction] ?? ""} · desde las ${formatTime(data.currentTrip.startedAt)}`}
                        />
                    )}
                </Card>
            )}

            <View style={styles.section}>
                <AppText variant="subtitle">Incidencias recientes</AppText>
                {data.recentIncidents.length ? (
                    data.recentIncidents.map((incident) => <IncidentCard key={incident.id} incident={incident} />)
                ) : (
                    <AppText variant="caption" tone="muted">
                        No ha informado incidencias.
                    </AppText>
                )}
            </View>

            <Card>
                <AppText variant="subtitle">{enabled ? "Deshabilitar la cuenta" : "Habilitar la cuenta"}</AppText>
                <AppText variant="caption" tone="muted">
                    {enabled
                        ? busy
                            ? "Tiene un turno o viaje en curso. Podrás deshabilitar la cuenta cuando termine."
                            : "Deja de poder iniciar sesión y de recibir turnos. Su historial se conserva."
                        : "Vuelve a poder iniciar sesión y recibir turnos."}
                </AppText>
                <Button
                    title={enabled ? "Deshabilitar conductor" : "Habilitar conductor"}
                    icon={enabled ? "person-remove-outline" : "person-add-outline"}
                    variant={enabled ? "danger" : "primary"}
                    onPress={toggleStatus}
                    loading={changingStatus}
                    disabled={enabled && busy}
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
    section: {
        gap: 12
    }
})
