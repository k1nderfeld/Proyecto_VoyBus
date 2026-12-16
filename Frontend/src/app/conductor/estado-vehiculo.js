import { useState } from "react"
import { StyleSheet, View } from "react-native"
import { router, useLocalSearchParams } from "expo-router"
import { AppText } from "../../components/AppText"
import { Badge } from "../../components/Badge"
import { Button } from "../../components/Button"
import { Card } from "../../components/Card"
import { Fact } from "../../components/Fact"
import { RequireAuth } from "../../components/RequireAuth"
import { Screen } from "../../components/Screen"
import { ScreenHeader } from "../../components/ScreenHeader"
import { ErrorState, Loader, Notice } from "../../components/States"
import { VehicleStatusPicker } from "../../components/VehicleStatusPicker"
import { useDriverTrip } from "../../context/DriverTripContext"
import { useToast } from "../../context/ToastContext"
import { useApiData } from "../../hooks/useApiData"
import { api } from "../../api/client"
import { confirmAction } from "../../lib/confirm"
import { formatLongDate, formatTime } from "../../lib/format"
import { formatTimeRange, vehicleStatusNeedsNotes, vehicleStatusTone } from "../../lib/driver"
import { fieldErrors } from "../../lib/validation"

const actions = {
    iniciar: {
        title: "Iniciar turno",
        question: "¿En qué estado recibes el vehículo?",
        description: "Revisa el vehículo antes de salir. El estado que informes queda en su bitácora.",
        button: "Iniciar turno",
        icon: "play-outline",
        path: "start"
    },
    terminar: {
        title: "Terminar turno",
        question: "¿En qué estado entregas el vehículo?",
        description: "Informa cómo queda el vehículo para el siguiente turno. El estado queda en su bitácora.",
        button: "Terminar turno",
        icon: "stop-circle-outline",
        path: "finish"
    }
}

// Inicio y término del turno (VEH-03): el conductor informa el estado en que recibe o entrega el
// vehículo. Se abre desde la pestaña Turno o el detalle del turno con ?turno=<id>&accion=iniciar|terminar.
export default function VehicleReportScreen() {
    const { accion } = useLocalSearchParams()
    const action = actions[accion] ?? actions.iniciar

    return (
        <RequireAuth driverOnly title={action.title} fallback="/turno">
            <VehicleReportContent action={action} />
        </RequireAuth>
    )
}

function VehicleReportContent({ action }) {
    const toast = useToast()
    const { turno: shiftId } = useLocalSearchParams()
    const { trip } = useDriverTrip()
    const [vehicleStatus, setVehicleStatus] = useState(null)
    const [notes, setNotes] = useState("")
    const [errors, setErrors] = useState({})
    const [saving, setSaving] = useState(false)
    const finishing = action.path === "finish"

    const shift = useApiData(
        ({ signal }) => api.get(`/driver/shifts/${shiftId}`, { signal }).then((response) => response.data),
        [shiftId]
    )
    const data = shift.data

    const header = <ScreenHeader title={action.title} fallback="/turno" />

    if (shift.loading && !data) {
        return (
            <Screen>
                {header}
                <Loader label="Cargando el turno" />
            </Screen>
        )
    }

    if (shift.error || !data) {
        return (
            <Screen>
                {header}
                <ErrorState message={shift.error} onRetry={shift.reload} />
            </Screen>
        )
    }

    const { vehicle } = data
    const pendingTrips = data.plannedTrips.filter((plannedTrip) => plannedTrip.status === "pending").length
    const alreadyDone = finishing ? data.status === "finished" : data.status !== "planned"
    const inMaintenance = !finishing && vehicle.status === "maintenance"
    const tripInProgress = finishing && Boolean(trip)

    const submit = async () => {
        const nextErrors = {}
        const trimmed = notes.trim()

        if (!vehicleStatus) nextErrors.vehicleStatus = "Elige el estado del vehículo."
        if (vehicleStatusNeedsNotes(vehicleStatus) && !trimmed) {
            nextErrors.notes = "Describe las observaciones o el problema del vehículo."
        }

        if (Object.keys(nextErrors).length) {
            setErrors(nextErrors)
            return
        }

        if (finishing) {
            const confirmed = await confirmAction({
                title: "Terminar turno",
                message: pendingTrips
                    ? `Se registrará la hora de término. ${pendingTrips === 1 ? "El viaje sin iniciar quedará" : `Los ${pendingTrips} viajes sin iniciar quedarán`} como no realizados.`
                    : "Se registrará la hora de término del turno.",
                confirmLabel: "Terminar",
                destructive: true
            })

            if (!confirmed) return
        }

        setSaving(true)
        setErrors({})

        try {
            const response = await api.post(`/driver/shifts/${data.id}/${action.path}`, {
                vehicleStatus,
                notes: trimmed || undefined
            })
            const updated = response.data
            const compliance = finishing ? updated.compliance.end : updated.compliance.start

            toast.success(response.message)

            // Con un inicio atrasado o un término anticipado se lleva al detalle para justificarlo.
            if (compliance.canJustify) router.replace(`/conductor/turnos/${updated.id}`)
            else router.dismissTo("/turno")
        } catch (requestError) {
            const fields = fieldErrors(requestError)
            setErrors(fields)
            if (!Object.keys(fields).length) toast.error(requestError.message)
            shift.reload()
        } finally {
            setSaving(false)
        }
    }

    return (
        <Screen>
            {header}

            <View style={styles.intro}>
                <AppText variant="overline" tone="primary">
                    {formatLongDate(data.plannedStartAt)}
                </AppText>
                <AppText variant="title" accessibilityRole="header">
                    {action.title}
                </AppText>
            </View>

            <Card>
                <Fact icon="bus-outline" label="Vehículo" value={`${vehicle.code} · Patente ${vehicle.plate}`}>
                    <Badge label={vehicle.statusLabel} tone={vehicleStatusTone(vehicle.status)} />
                </Fact>
                <Fact icon="time-outline" label="Horario planificado" value={formatTimeRange(data.plannedStartAt, data.plannedEndAt)} />
                {finishing && data.actualStartAt && (
                    <Fact icon="play-circle-outline" label="Inicio registrado" value={formatTime(data.actualStartAt)} />
                )}
            </Card>

            {alreadyDone ? (
                <Notice tone="info" title={finishing ? "El turno ya finalizó" : "El turno ya comenzó"}>
                    {`Este turno está ${data.statusLabel.toLowerCase()}.`}
                </Notice>
            ) : inMaintenance ? (
                <Notice tone="danger" title="Vehículo en mantenimiento">
                    {`El vehículo ${vehicle.code} está en mantenimiento, por lo que no puedes iniciar el turno. Comunícate con el administrador.`}
                </Notice>
            ) : tripInProgress ? (
                <>
                    <Notice tone="warning" title="Tienes un viaje en curso">
                        Finaliza el viaje en curso antes de terminar el turno.
                    </Notice>
                    <Button
                        title="Ver viaje en curso"
                        icon="navigate-outline"
                        variant="secondary"
                        onPress={() => router.push("/conductor/viaje")}
                    />
                </>
            ) : (
                <>
                    <View style={styles.question}>
                        <AppText variant="subtitle">{action.question}</AppText>
                        <AppText variant="caption" tone="muted">
                            {action.description}
                        </AppText>
                    </View>

                    <VehicleStatusPicker
                        value={vehicleStatus}
                        onChange={(value) => {
                            setVehicleStatus(value)
                            setErrors((current) => ({ ...current, vehicleStatus: undefined }))
                        }}
                        notes={notes}
                        onNotesChange={(value) => {
                            setNotes(value)
                            setErrors((current) => ({ ...current, notes: undefined }))
                        }}
                        errors={errors}
                    />

                    {vehicleStatus === "out_of_service" && (
                        <Notice tone="warning" title="Vehículo fuera de servicio">
                            {finishing
                                ? "El vehículo quedará fuera de servicio hasta que el administrador lo revise."
                                : "El turno comenzará igual, pero no podrás iniciar viajes con este vehículo."}
                        </Notice>
                    )}

                    {finishing && pendingTrips > 0 && (
                        <Notice tone="info">
                            {pendingTrips === 1
                                ? "Queda 1 viaje sin iniciar: al terminar el turno quedará como no realizado."
                                : `Quedan ${pendingTrips} viajes sin iniciar: al terminar el turno quedarán como no realizados.`}
                        </Notice>
                    )}

                    <Button
                        title={action.button}
                        icon={action.icon}
                        variant={finishing ? "danger" : "primary"}
                        onPress={submit}
                        loading={saving}
                    />
                </>
            )}
        </Screen>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 4
    },
    question: {
        gap: 4
    }
})
