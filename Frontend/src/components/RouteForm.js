import { useState } from "react"
import { StyleSheet, View } from "react-native"
import { AppText } from "./AppText"
import { Button } from "./Button"
import { Segmented } from "./Segmented"
import { TextField } from "./TextField"
import { useToast } from "../context/ToastContext"
import { changedFields, formErrorsFrom } from "../lib/admin"
import { DIRECTION_OPTIONS, ROUTE_STATUS_OPTIONS, tripsInProgressLabel, validateName } from "../lib/network"

// Datos de un recorrido (ADM-01): nombre, sentido y, al editar, si está activo. Los paraderos y horarios se
// editan aparte. route: recorrido a editar, o nada para crear uno con defaultDirection. El sentido no se
// puede cambiar mientras el recorrido tenga viajes en curso.
export function RouteForm({ route, defaultDirection = "outbound", takenDirections = [], onSubmit, onSaved }) {
    const toast = useToast()
    const editing = Boolean(route)
    const original = editing
        ? { name: route.name, direction: route.direction, status: route.status }
        : { name: "", direction: defaultDirection, status: "active" }
    const [form, setForm] = useState(original)
    const [errors, setErrors] = useState({})
    const [saving, setSaving] = useState(false)

    const update = (field) => (value) => setForm((current) => ({ ...current, [field]: value }))

    const values = { name: form.name.trim(), direction: form.direction, status: form.status }
    const changes = editing ? changedFields(values, original) : { name: values.name, direction: values.direction }
    const hasChanges = !editing || Object.keys(changes).length > 0
    const tripsInProgress = route?.tripsInProgress ?? 0
    const directionLocked = tripsInProgress > 0

    const submit = async () => {
        const nextErrors = {
            name: validateName(values.name),
            direction: takenDirections.includes(values.direction) ? "La línea ya tiene un recorrido en ese sentido." : null
        }

        if (Object.values(nextErrors).some(Boolean)) {
            setErrors(nextErrors)
            return
        }

        setSaving(true)
        setErrors({})

        try {
            const response = await onSubmit(changes)
            toast.success(response.message)
            onSaved?.(response.data)
        } catch (requestError) {
            setErrors(formErrorsFrom(requestError))
            toast.error(requestError.message)
        } finally {
            setSaving(false)
        }
    }

    return (
        <View style={styles.form}>
            <TextField
                label="Nombre"
                icon="git-branch-outline"
                placeholder="Por ejemplo: Plaza Colón - Universidad"
                hint="Suele indicar el paradero de inicio y el de término."
                value={form.name}
                onChangeText={update("name")}
                error={errors.name}
                maxLength={80}
            />

            <View style={styles.group}>
                <AppText variant="label" tone="soft">
                    Sentido
                </AppText>
                {directionLocked ? (
                    <AppText variant="caption" tone="muted">
                        {`${DIRECTION_OPTIONS.find((option) => option.value === form.direction)?.label}. No se puede cambiar mientras el recorrido tenga ${tripsInProgressLabel(tripsInProgress)}.`}
                    </AppText>
                ) : (
                    <Segmented
                        options={DIRECTION_OPTIONS}
                        value={form.direction}
                        onChange={update("direction")}
                        accessibilityLabel="Sentido del recorrido"
                    />
                )}
                {errors.direction && (
                    <AppText variant="caption" tone="danger">
                        {errors.direction}
                    </AppText>
                )}
            </View>

            {editing && (
                <View style={styles.group}>
                    <AppText variant="label" tone="soft">
                        Estado
                    </AppText>
                    <Segmented
                        options={ROUTE_STATUS_OPTIONS}
                        value={form.status}
                        onChange={update("status")}
                        accessibilityLabel="Estado del recorrido"
                    />
                    <AppText variant="caption" tone="muted">
                        {form.status === "active"
                            ? "Se muestra a los pasajeros y se puede usar en turnos."
                            : "Deja de mostrarse a los pasajeros y no se puede usar en turnos nuevos. Los viajes en curso terminan normalmente."}
                    </AppText>
                </View>
            )}

            <Button
                title={editing ? "Guardar cambios" : "Crear recorrido"}
                icon={editing ? "save-outline" : "add"}
                onPress={submit}
                loading={saving}
                disabled={!hasChanges}
            />
        </View>
    )
}

const styles = StyleSheet.create({
    form: {
        gap: 16
    },
    group: {
        gap: 8
    }
})
