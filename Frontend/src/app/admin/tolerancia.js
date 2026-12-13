import { useState } from "react"
import { StyleSheet, View } from "react-native"
import { router } from "expo-router"
import { AppText } from "../../components/AppText"
import { Button } from "../../components/Button"
import { Card } from "../../components/Card"
import { RequireAuth } from "../../components/RequireAuth"
import { Screen } from "../../components/Screen"
import { ScreenHeader } from "../../components/ScreenHeader"
import { ErrorState, Loader } from "../../components/States"
import { TextField } from "../../components/TextField"
import { useToast } from "../../context/ToastContext"
import { useApiData } from "../../hooks/useApiData"
import { api } from "../../api/client"
import { formErrorsFrom } from "../../lib/admin"
import { MAX_TOLERANCE_MINUTES } from "../../lib/shifts"

// Margen de tolerancia para identificar atrasos (ADM-03): minutos de diferencia con lo planificado con los
// que el inicio o el término de un turno, o el inicio de un viaje, todavía se consideran a tiempo.
// El cambio se aplica al cumplimiento de todos los turnos, incluidos los anteriores.
export default function ToleranceScreen() {
    return (
        <RequireAuth adminOnly title="Margen de tolerancia" fallback="/panel">
            <ToleranceContent />
        </RequireAuth>
    )
}

function ToleranceContent() {
    const settings = useApiData(
        ({ signal }) => api.get("/admin/settings/operation", { signal }).then((response) => response.data),
        []
    )

    return (
        <Screen>
            <ScreenHeader title="Margen de tolerancia" fallback="/panel" />
            {settings.loading && !settings.data && <Loader label="Cargando la configuración" />}
            {settings.error && <ErrorState message={settings.error} onRetry={settings.reload} />}
            {settings.data && <ToleranceForm key={settings.data.delayToleranceMinutes} current={settings.data.delayToleranceMinutes} />}
        </Screen>
    )
}

function ToleranceForm({ current }) {
    const toast = useToast()
    const [value, setValue] = useState(String(current))
    const [error, setError] = useState(null)
    const [saving, setSaving] = useState(false)
    const minutes = Number(value)
    const valid = /^\d{1,3}$/.test(value.trim()) && minutes <= MAX_TOLERANCE_MINUTES

    const save = async () => {
        if (!valid) {
            setError(`Indica un número entero entre 0 y ${MAX_TOLERANCE_MINUTES} minutos.`)
            return
        }

        setSaving(true)
        setError(null)

        try {
            const response = await api.put("/admin/settings/operation", { delayToleranceMinutes: minutes })
            toast.success(response.message)
            if (router.canGoBack()) router.back()
            else router.replace("/panel")
        } catch (requestError) {
            setError(formErrorsFrom(requestError).delayToleranceMinutes ?? requestError.message)
            toast.error(requestError.message)
        } finally {
            setSaving(false)
        }
    }

    return (
        <>
            <View style={styles.intro}>
                <AppText variant="title" accessibilityRole="header">
                    Margen de tolerancia
                </AppText>
                <AppText variant="caption" tone="muted">
                    Minutos de diferencia con lo planificado que se aceptan antes de considerar un atraso o un término
                    anticipado.
                </AppText>
            </View>

            <Card>
                <TextField
                    label="Minutos de tolerancia"
                    icon="timer-outline"
                    value={value}
                    onChangeText={(text) => {
                        setValue(text.replace(/[^\d]/g, ""))
                        setError(null)
                    }}
                    error={error}
                    hint={`Entre 0 y ${MAX_TOLERANCE_MINUTES} minutos.`}
                    keyboardType="number-pad"
                    maxLength={3}
                />
                {valid && (
                    <AppText variant="caption" tone="soft">
                        {`Por ejemplo, con ${minutes} min, un turno planificado a las 08:00 que comienza a las ${exampleTime(minutes)} se considera a tiempo.`}
                    </AppText>
                )}
            </Card>

            <AppText variant="caption" tone="muted">
                El cambio se aplica al cumplimiento de todos los turnos, incluidos los anteriores.
            </AppText>

            <Button
                title="Guardar margen"
                icon="save-outline"
                onPress={save}
                loading={saving}
                disabled={valid && minutes === current}
            />
        </>
    )
}

const exampleTime = (minutes) => {
    const total = 8 * 60 + minutes
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`
}

const styles = StyleSheet.create({
    intro: {
        gap: 4
    }
})
