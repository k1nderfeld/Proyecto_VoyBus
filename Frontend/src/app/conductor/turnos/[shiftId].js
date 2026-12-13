import { useCallback, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"
import { router, useFocusEffect, useLocalSearchParams } from "expo-router"
import { AppText } from "../../../components/AppText"
import { Badge } from "../../../components/Badge"
import { Button } from "../../../components/Button"
import { Card } from "../../../components/Card"
import { IncidentCard } from "../../../components/IncidentCard"
import { RequireAuth } from "../../../components/RequireAuth"
import { Screen } from "../../../components/Screen"
import { ScreenHeader } from "../../../components/ScreenHeader"
import { ShiftComplianceCard, ShiftTripsCard, ShiftVehicleCard } from "../../../components/ShiftSections"
import { EmptyState, ErrorState, Loader } from "../../../components/States"
import { TextField } from "../../../components/TextField"
import { useDriverTrip } from "../../../context/DriverTripContext"
import { useToast } from "../../../context/ToastContext"
import { useApiData } from "../../../hooks/useApiData"
import { api } from "../../../api/client"
import { formatDateTime, formatLongDate, formatTime } from "../../../lib/format"
import {
    TEXT_MIN_LENGTH,
    NOTES_MAX_LENGTH,
    formatTimeRange,
    shiftStatusTone
} from "../../../lib/driver"
import { fieldErrors } from "../../../lib/validation"

// Detalle de un turno (VEH-03): cumplimiento del inicio, del término y de cada viaje frente a lo
// planificado, justificación de los incumplimientos, estado del vehículo e incidencias del turno.
export default function ShiftDetailScreen() {
    return (
        <RequireAuth driverOnly title="Detalle del turno" fallback="/conductor/turnos">
            <ShiftDetailContent />
        </RequireAuth>
    )
}

function ShiftDetailContent() {
    const { shiftId } = useLocalSearchParams()
    const { trip } = useDriverTrip()

    // Un turno eliminado o reasignado a otro conductor responde 404: se informa sin tratarlo como error,
    // ya que se puede llegar a él desde un aviso anterior (NTF-02).
    const shift = useApiData(
        ({ signal }) =>
            api
                .get(`/driver/shifts/${shiftId}`, { signal })
                .then((response) => response.data)
                .catch((error) => {
                    if (error.status === 404) return { missing: true }
                    throw error
                }),
        [shiftId]
    )
    const reload = shift.reload
    const firstFocus = useRef(true)

    // Al volver desde el inicio o término del turno, o desde una incidencia nueva, se actualiza el detalle.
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
    const header = <ScreenHeader title="Detalle del turno" fallback="/conductor/turnos" />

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
                    title="Este turno ya no está asignado"
                    description="El administrador lo eliminó o lo asignó a otro conductor. Revisa tus turnos vigentes."
                    actionLabel="Ver mis turnos"
                    onAction={() => router.replace("/conductor/turnos")}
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

    const { compliance, vehicle } = data
    const showStartJustification = compliance.start.canJustify || Boolean(compliance.start.justification)
    const showEndJustification = compliance.end.canJustify || Boolean(compliance.end.justification)

    return (
        <Screen refreshing={shift.loading} onRefresh={reload}>
            {header}

            <View style={styles.intro}>
                <AppText variant="overline" tone="primary">
                    {formatLongDate(data.plannedStartAt)}
                </AppText>
                <AppText variant="title" accessibilityRole="header">
                    {`Turno ${formatTimeRange(data.plannedStartAt, data.plannedEndAt)}`}
                </AppText>
                <View style={styles.row}>
                    <Badge label={data.statusLabel} tone={shiftStatusTone(data.status)} />
                    <AppText variant="caption" tone="muted">
                        {`${vehicle.code} · Patente ${vehicle.plate}`}
                    </AppText>
                </View>
            </View>

            <ShiftDetailActions shift={data} tripInProgress={Boolean(trip)} />

            <ShiftComplianceCard compliance={compliance} />

            {showStartJustification && (
                <JustificationCard
                    key={`start-${compliance.start.justifiedAt}`}
                    shiftId={data.id}
                    type="start"
                    result={compliance.start}
                    onSaved={reload}
                />
            )}
            {showEndJustification && (
                <JustificationCard
                    key={`end-${compliance.end.justifiedAt}`}
                    shiftId={data.id}
                    type="end"
                    result={compliance.end}
                    onSaved={reload}
                />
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

// Botones según el estado del turno: iniciarlo si está planificado y dentro del horario permitido,
// o informar una incidencia y terminarlo si está en curso.
function ShiftDetailActions({ shift, tripInProgress }) {
    const [now] = useState(() => Date.now())

    if (shift.status === "planned") {
        const from = new Date(shift.tripsAvailableFrom).getTime()
        const until = new Date(shift.tripsAvailableUntil).getTime()

        if (now > until) return null

        return (
            <View style={styles.actions}>
                <Button
                    title="Iniciar turno"
                    icon="play-outline"
                    disabled={now < from}
                    onPress={() => router.push(`/conductor/estado-vehiculo?turno=${shift.id}&accion=iniciar`)}
                />
                {now < from && (
                    <AppText variant="caption" tone="muted" align="center">
                        {`Podrás iniciarlo desde las ${formatTime(shift.tripsAvailableFrom)}.`}
                    </AppText>
                )}
            </View>
        )
    }

    if (shift.status !== "in_progress") return null

    return (
        <View style={styles.actions}>
            <Button
                title="Informar incidencia"
                icon="warning-outline"
                variant="secondary"
                onPress={() => router.push("/conductor/incidencias/nueva")}
            />
            <Button
                title="Terminar turno"
                icon="stop-circle-outline"
                variant="ghost"
                disabled={tripInProgress}
                onPress={() => router.push(`/conductor/estado-vehiculo?turno=${shift.id}&accion=terminar`)}
            />
            {tripInProgress && (
                <AppText variant="caption" tone="muted" align="center">
                    Finaliza el viaje en curso para terminar el turno.
                </AppText>
            )}
        </View>
    )
}

const justificationTitles = {
    start: "Justificación del inicio",
    end: "Justificación del término"
}

// Justificación de un inicio con atraso, de un turno no iniciado o de un término anticipado (VEH-03).
// Se guarda aparte: las horas planificadas y registradas no cambian. Se puede reemplazar mientras
// el incumplimiento siga siendo justificable.
function JustificationCard({ shiftId, type, result, onSaved }) {
    const toast = useToast()
    const [editing, setEditing] = useState(!result.justification)
    const [text, setText] = useState(result.justification ?? "")
    const [error, setError] = useState(null)
    const [saving, setSaving] = useState(false)

    const save = async () => {
        const trimmed = text.trim()

        if (trimmed.length < TEXT_MIN_LENGTH) {
            setError(`Escribe el motivo con al menos ${TEXT_MIN_LENGTH} caracteres.`)
            return
        }

        setSaving(true)
        setError(null)

        try {
            const response = await api.post(`/driver/shifts/${shiftId}/justification`, { type, text: trimmed })
            toast.success(response.message)
            setEditing(false)
            onSaved()
        } catch (requestError) {
            const fields = fieldErrors(requestError)
            setError(fields.text || fields.type || requestError.message)
        } finally {
            setSaving(false)
        }
    }

    const cancel = () => {
        setText(result.justification ?? "")
        setError(null)
        setEditing(false)
    }

    return (
        <Card>
            <View style={styles.cardHeader}>
                <AppText variant="subtitle">{justificationTitles[type]}</AppText>
                <Badge
                    label={result.justification ? "Justificado" : "Sin justificar"}
                    tone={result.justification ? "success" : "warning"}
                />
            </View>

            {editing ? (
                <>
                    <AppText variant="caption" tone="muted">
                        {`Explica el motivo (${result.statusLabel.toLowerCase()}). Las horas planificadas y registradas no se modifican.`}
                    </AppText>
                    <TextField
                        label="Motivo"
                        value={text}
                        onChangeText={(value) => {
                            setText(value)
                            setError(null)
                        }}
                        error={error}
                        placeholder="Por ejemplo: congestión por un accidente en la ruta"
                        multiline
                        maxLength={NOTES_MAX_LENGTH}
                    />
                    <Button title="Guardar justificación" icon="checkmark" onPress={save} loading={saving} />
                    {result.justification && <Button title="Cancelar" variant="ghost" onPress={cancel} />}
                </>
            ) : (
                <>
                    <AppText variant="body">{result.justification}</AppText>
                    <AppText variant="caption" tone="muted">
                        {`Registrada el ${formatDateTime(result.justifiedAt)}`}
                    </AppText>
                    {result.canJustify && (
                        <Button title="Cambiar justificación" icon="create-outline" variant="ghost" size="sm" onPress={() => setEditing(true)} />
                    )}
                </>
            )}
        </Card>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 6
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
    actions: {
        gap: 10
    },
    cardHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8
    },
    compliance: {
        gap: 8,
        padding: 12
    },
    times: {
        flexDirection: "row",
        gap: 12
    },
    logs: {
        gap: 10
    },
    log: {
        gap: 2
    }
})
