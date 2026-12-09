import { useState } from "react"
import { StyleSheet, View } from "react-native"
import { router } from "expo-router"
import { AppText } from "../../../components/AppText"
import { Button } from "../../../components/Button"
import { Card } from "../../../components/Card"
import { Checkbox } from "../../../components/Checkbox"
import { Fact } from "../../../components/Fact"
import { RequireAuth } from "../../../components/RequireAuth"
import { Screen } from "../../../components/Screen"
import { ScreenHeader } from "../../../components/ScreenHeader"
import { Segmented } from "../../../components/Segmented"
import { ErrorState, Loader, Notice } from "../../../components/States"
import { TextField } from "../../../components/TextField"
import { VehicleStatusPicker } from "../../../components/VehicleStatusPicker"
import { useDriverTrip } from "../../../context/DriverTripContext"
import { useToast } from "../../../context/ToastContext"
import { useApiData } from "../../../hooks/useApiData"
import { api } from "../../../api/client"
import { NOTES_MAX_LENGTH, TEXT_MIN_LENGTH } from "../../../lib/driver"
import { fieldErrors } from "../../../lib/validation"

const categories = [
    { value: "vehicle", label: "Vehículo" },
    { value: "route", label: "Recorrido" }
]

const placeholders = {
    vehicle: "Por ejemplo: la puerta trasera no cierra bien",
    route: "Por ejemplo: desvío por trabajos en la avenida Argentina"
}

// Nueva incidencia (VEH-03): un problema del vehículo o del recorrido durante el turno en curso. Si es
// del vehículo, se puede informar además el estado en que quedó, que se registra en su bitácora.
export default function NewIncidentScreen() {
    return (
        <RequireAuth driverOnly title="Informar incidencia" fallback="/conductor/incidencias">
            <NewIncidentContent />
        </RequireAuth>
    )
}

function NewIncidentContent() {
    const toast = useToast()
    const { trip } = useDriverTrip()
    const [category, setCategory] = useState("vehicle")
    const [description, setDescription] = useState("")
    const [statusChanged, setStatusChanged] = useState(false)
    const [vehicleStatus, setVehicleStatus] = useState(null)
    const [errors, setErrors] = useState({})
    const [saving, setSaving] = useState(false)

    const assignment = useApiData(
        ({ signal }) => api.get("/driver/assignment", { signal }).then((response) => response.data),
        []
    )
    const shift = assignment.data
    const header = <ScreenHeader title="Informar incidencia" fallback="/conductor/incidencias" />

    if (assignment.loading && !shift) {
        return (
            <Screen>
                {header}
                <Loader label="Cargando tu turno" />
            </Screen>
        )
    }

    if (assignment.error) {
        return (
            <Screen>
                {header}
                <ErrorState message={assignment.error} onRetry={assignment.reload} />
            </Screen>
        )
    }

    if (shift?.status !== "in_progress") {
        return (
            <Screen>
                {header}
                <Notice tone="info" title="Sin turno en curso">
                    Solo puedes informar incidencias durante un turno en curso. Inicia tu turno desde la pestaña Turno.
                </Notice>
                <Button title="Ver mi turno" icon="briefcase-outline" variant="secondary" onPress={() => router.dismissTo("/turno")} />
            </Screen>
        )
    }

    const reportsStatus = category === "vehicle" && statusChanged

    const submit = async () => {
        const nextErrors = {}
        const trimmed = description.trim()

        if (trimmed.length < TEXT_MIN_LENGTH) {
            nextErrors.description = `Describe la incidencia con al menos ${TEXT_MIN_LENGTH} caracteres.`
        }
        if (reportsStatus && !vehicleStatus) nextErrors.vehicleStatus = "Elige el estado en que quedó el vehículo."

        if (Object.keys(nextErrors).length) {
            setErrors(nextErrors)
            return
        }

        setSaving(true)
        setErrors({})

        try {
            const response = await api.post("/driver/incidents", {
                category,
                description: trimmed,
                vehicleStatus: reportsStatus ? vehicleStatus : undefined
            })
            toast.success(response.message)
            router.back()
        } catch (requestError) {
            const fields = fieldErrors(requestError)
            setErrors(fields)
            if (!Object.keys(fields).length) toast.error(requestError.message)
        } finally {
            setSaving(false)
        }
    }

    return (
        <Screen>
            {header}

            <View style={styles.intro}>
                <AppText variant="title" accessibilityRole="header">
                    Informar incidencia
                </AppText>
                <AppText variant="caption" tone="muted">
                    La incidencia queda registrada en tu turno para que el administrador la revise.
                </AppText>
            </View>

            <Card>
                <Fact icon="bus-outline" label="Vehículo" value={`${shift.vehicle.code} · Patente ${shift.vehicle.plate}`} />
                <Fact
                    icon="navigate-outline"
                    label="Viaje"
                    value={trip ? `Línea ${trip.line.code} · ${trip.route.directionLabel}` : "Sin viaje en curso"}
                />
            </Card>

            <View style={styles.field}>
                <AppText variant="label" tone="soft">
                    ¿Qué tipo de problema es?
                </AppText>
                <Segmented options={categories} value={category} onChange={setCategory} accessibilityLabel="Tipo de incidencia" />
            </View>

            <TextField
                label="Descripción"
                value={description}
                onChangeText={(value) => {
                    setDescription(value)
                    setErrors((current) => ({ ...current, description: undefined }))
                }}
                error={errors.description}
                placeholder={placeholders[category]}
                multiline
                maxLength={NOTES_MAX_LENGTH}
            />

            {category === "vehicle" && (
                <>
                    <Checkbox
                        checked={statusChanged}
                        onChange={setStatusChanged}
                        label="El problema cambia el estado del vehículo"
                    />
                    {statusChanged && (
                        <VehicleStatusPicker
                            value={vehicleStatus}
                            onChange={(value) => {
                                setVehicleStatus(value)
                                setErrors((current) => ({ ...current, vehicleStatus: undefined }))
                            }}
                            errors={errors}
                            withNotes={false}
                        />
                    )}
                    {reportsStatus && vehicleStatus === "out_of_service" && (
                        <Notice tone="warning" title="Vehículo fuera de servicio">
                            {trip
                                ? "Podrás finalizar el viaje en curso, pero no iniciar viajes nuevos con este vehículo."
                                : "No podrás iniciar viajes nuevos con este vehículo."}
                        </Notice>
                    )}
                </>
            )}

            <Button title="Registrar incidencia" icon="send-outline" onPress={submit} loading={saving} />
        </Screen>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 4
    },
    field: {
        gap: 8
    }
})
