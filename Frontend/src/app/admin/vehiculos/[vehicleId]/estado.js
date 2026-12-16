import { useState } from "react"
import { StyleSheet, View } from "react-native"
import { router, useLocalSearchParams } from "expo-router"
import { AppText } from "../../../../components/AppText"
import { Badge } from "../../../../components/Badge"
import { Button } from "../../../../components/Button"
import { RequireAuth } from "../../../../components/RequireAuth"
import { Screen } from "../../../../components/Screen"
import { ScreenHeader } from "../../../../components/ScreenHeader"
import { ErrorState, Loader, Notice } from "../../../../components/States"
import { VehicleStatusPicker } from "../../../../components/VehicleStatusPicker"
import { useToast } from "../../../../context/ToastContext"
import { useApiData } from "../../../../hooks/useApiData"
import { api } from "../../../../api/client"
import { ADMIN_VEHICLE_STATUSES, REASON_MIN_LENGTH, formErrorsFrom } from "../../../../lib/admin"
import { vehicleBlocksTrips, vehicleStatusTone } from "../../../../lib/driver"

// Cambio del estado operativo de un vehículo (ADM-02): operativo, operativo con observaciones, en
// mantenimiento o fuera de servicio. Siempre se indica el motivo; el cambio queda en el historial con la
// fecha y el administrador responsable, y el conductor asignado recibe un aviso (NTF-02).
export default function VehicleStatusScreen() {
    return (
        <RequireAuth adminOnly title="Cambiar estado" fallback="/admin/vehiculos">
            <VehicleStatusContent />
        </RequireAuth>
    )
}

function VehicleStatusContent() {
    const { vehicleId } = useLocalSearchParams()
    const toast = useToast()
    const [status, setStatus] = useState(null)
    const [reason, setReason] = useState("")
    const [errors, setErrors] = useState({})
    const [saving, setSaving] = useState(false)
    const fallback = `/admin/vehiculos/${vehicleId}`

    const vehicle = useApiData(
        ({ signal }) => api.get(`/admin/vehicles/${vehicleId}`, { signal }).then((response) => response.data),
        [vehicleId]
    )
    const data = vehicle.data

    const submit = async () => {
        const nextErrors = {}
        const text = reason.trim()

        if (!status) nextErrors.vehicleStatus = "Elige el nuevo estado del vehículo."
        else if (status === data.status) nextErrors.vehicleStatus = `El vehículo ya está ${data.statusLabel.toLowerCase()}.`
        if (text.length < REASON_MIN_LENGTH) nextErrors.notes = `Explica el motivo en al menos ${REASON_MIN_LENGTH} caracteres.`

        if (Object.keys(nextErrors).length) {
            setErrors(nextErrors)
            return
        }

        setSaving(true)
        setErrors({})

        try {
            const response = await api.put(`/admin/vehicles/${vehicleId}/status`, { status, reason: text })
            toast.success(response.message)
            if (router.canGoBack()) router.back()
            else router.replace(fallback)
        } catch (requestError) {
            const fields = formErrorsFrom(requestError)
            setErrors({ vehicleStatus: fields.status, notes: fields.reason })
            toast.error(requestError.message)
        } finally {
            setSaving(false)
        }
    }

    return (
        <Screen>
            <ScreenHeader title="Cambiar estado" fallback={fallback} />
            {vehicle.loading && !data && <Loader label="Cargando el vehículo" />}
            {vehicle.error && <ErrorState message={vehicle.error} onRetry={vehicle.reload} />}
            {data && (
                <>
                    <View style={styles.intro}>
                        <AppText variant="title" accessibilityRole="header">
                            {`Estado de ${data.code}`}
                        </AppText>
                        <View style={styles.current}>
                            <AppText variant="caption" tone="muted">
                                Estado actual
                            </AppText>
                            <Badge label={data.statusLabel} tone={vehicleStatusTone(data.status)} />
                        </View>
                    </View>

                    <VehicleStatusPicker
                        value={status}
                        onChange={setStatus}
                        notes={reason}
                        onNotesChange={setReason}
                        errors={errors}
                        options={ADMIN_VEHICLE_STATUSES}
                        alwaysNotes
                        notesLabel="Motivo del cambio"
                        notesHint="Queda en el historial del vehículo junto con la fecha y tu nombre."
                        notesPlaceholder="Por ejemplo: cambio de pastillas de freno en el taller"
                    />

                    {data.currentTrip && status && vehicleBlocksTrips(status) && (
                        <Notice tone="warning" title="El vehículo está en viaje">
                            El viaje en curso puede terminar normalmente, pero no podrá iniciar viajes nuevos.
                        </Notice>
                    )}

                    <Button title="Guardar estado" icon="save-outline" onPress={submit} loading={saving} />
                </>
            )}
        </Screen>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 8
    },
    current: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8
    }
})
