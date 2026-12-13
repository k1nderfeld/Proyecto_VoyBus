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
import { ShiftComplianceCard, ShiftTripsCard, ShiftVehicleCard } from "../../../../components/ShiftSections"
import { EmptyState, ErrorState, Loader } from "../../../../components/States"
import { useToast } from "../../../../context/ToastContext"
import { useApiData } from "../../../../hooks/useApiData"
import { api } from "../../../../api/client"
import { confirmAction } from "../../../../lib/confirm"
import { formatDateTime, formatLongDate } from "../../../../lib/format"
import { formatTimeRange, shiftStatusTone } from "../../../../lib/driver"

// Detalle de un turno para el administrador (ADM-03): asignación, cumplimiento, viajes planificados y
// realizados, justificaciones del conductor, estado del vehículo e incidencias. Los turnos que aún no
// comienzan se pueden modificar o eliminar.
export default function ShiftAdminDetailScreen() {
    return (
        <RequireAuth adminOnly title="Turno" fallback="/admin/turnos">
            <ShiftAdminDetailContent />
        </RequireAuth>
    )
}

function ShiftAdminDetailContent() {
    const { shiftId } = useLocalSearchParams()
    const toast = useToast()
    const [deleting, setDeleting] = useState(false)

    const shift = useApiData(
        ({ signal }) =>
            api
                .get(`/admin/shifts/${shiftId}`, { signal })
                .then((response) => response.data)
                .catch((error) => {
                    if (error.status === 404) return { missing: true }
                    throw error
                }),
        [shiftId]
    )
    const reload = shift.reload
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

    const data = shift.data
    const header = <ScreenHeader title="Turno" fallback="/admin/turnos" />

    if (shift.loading && !data) {
        return (
            <Screen>
                {header}
                <Loader label="Cargando el turno" />
            </Screen>
        )
    }

    if (data?.missing) {
        return (
            <Screen>
                {header}
                <EmptyState
                    icon="calendar-clear-outline"
                    title="No encontramos este turno"
                    description="Es posible que se haya eliminado."
                    actionLabel="Ver turnos"
                    onAction={() => router.replace("/admin/turnos")}
                />
            </Screen>
        )
    }

    if (shift.error || !data) {
        return (
            <Screen>
                {header}
                <ErrorState message={shift.error} onRetry={reload} />
            </Screen>
        )
    }

    const { driver, vehicle, justifications } = data
    const range = formatTimeRange(data.plannedStartAt, data.plannedEndAt)

    const remove = async () => {
        const confirmed = await confirmAction({
            title: "Eliminar turno",
            message: `Se eliminará el turno de ${range} de ${driver?.name ?? "este conductor"} con ${data.plannedTrips.length === 1 ? "su viaje" : `sus ${data.plannedTrips.length} viajes`}. El conductor recibirá un aviso.`,
            confirmLabel: "Eliminar",
            destructive: true
        })
        if (!confirmed) return

        setDeleting(true)

        try {
            const response = await api.delete(`/admin/shifts/${data.id}`)
            toast.success(response.message)
            if (router.canGoBack()) router.back()
            else router.replace("/admin/turnos")
        } catch (requestError) {
            toast.error(requestError.message)
            reload()
        } finally {
            setDeleting(false)
        }
    }

    return (
        <Screen refreshing={shift.loading} onRefresh={reload}>
            {header}

            <View style={styles.intro}>
                <AppText variant="overline" tone="primary">
                    {formatLongDate(data.plannedStartAt)}
                </AppText>
                <AppText variant="title" accessibilityRole="header">
                    {`Turno ${range}`}
                </AppText>
                <Badge label={data.statusLabel} tone={shiftStatusTone(data.status)} />
            </View>

            <Card>
                <AppText variant="subtitle">Asignación</AppText>
                <Fact
                    icon="person-outline"
                    label="Conductor"
                    value={driver ? `${driver.name}${driver.driverCode ? ` · ${driver.driverCode}` : ""}` : "Conductor eliminado"}
                />
                <Fact icon="bus-outline" label="Vehículo" value={`${vehicle.code} · Patente ${vehicle.plate}`} />
                <View style={styles.links}>
                    {driver && (
                        <Button
                            title="Ver conductor"
                            icon="person-outline"
                            variant="ghost"
                            size="sm"
                            onPress={() => router.push(`/admin/conductores/${driver.id}`)}
                        />
                    )}
                    <Button
                        title="Ver vehículo"
                        icon="bus-outline"
                        variant="ghost"
                        size="sm"
                        onPress={() => router.push(`/admin/vehiculos/${vehicle.id}`)}
                    />
                </View>
            </Card>

            {data.editable ? (
                <View style={styles.actions}>
                    <Button title="Modificar turno" icon="create-outline" onPress={() => router.push(`/admin/turnos/${data.id}/editar`)} />
                    <Button title="Eliminar turno" icon="trash-outline" variant="danger" onPress={remove} loading={deleting} />
                </View>
            ) : (
                <AppText variant="caption" tone="muted" align="center">
                    Solo se pueden modificar o eliminar turnos que aún no comienzan.
                </AppText>
            )}

            <ShiftComplianceCard compliance={data.compliance} />

            {(justifications.start || justifications.end) && (
                <Card>
                    <AppText variant="subtitle">Justificaciones del conductor</AppText>
                    <Justification title="Inicio del turno" justification={justifications.start} />
                    <Justification title="Término del turno" justification={justifications.end} />
                </Card>
            )}

            <ShiftTripsCard shift={data} />

            <ShiftVehicleCard shift={data} />

            <Card>
                <AppText variant="subtitle">Incidencias del turno</AppText>
                {data.incidents.length ? (
                    data.incidents.map((incident) => <IncidentCard key={incident.id} incident={incident} compact />)
                ) : (
                    <AppText variant="caption" tone="muted">
                        No se informaron incidencias en este turno.
                    </AppText>
                )}
            </Card>
        </Screen>
    )
}

function Justification({ title, justification }) {
    if (!justification) return null

    return (
        <View style={styles.justification}>
            <AppText variant="label">{title}</AppText>
            <AppText variant="body">{justification.text}</AppText>
            <AppText variant="caption" tone="muted">
                {`Registrada el ${formatDateTime(justification.justifiedAt)}`}
            </AppText>
        </View>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 6,
        alignItems: "flex-start"
    },
    links: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8
    },
    actions: {
        gap: 10
    },
    justification: {
        gap: 4
    }
})
