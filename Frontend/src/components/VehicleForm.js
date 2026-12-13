import { useState } from "react"
import { StyleSheet, View } from "react-native"
import { Button } from "./Button"
import { TextField } from "./TextField"
import { useToast } from "../context/ToastContext"
import {
    MAX_CAPACITY,
    PLATE_PATTERN,
    VEHICLE_CODE_PATTERN,
    changedFields,
    formErrorsFrom,
    normalizeCode,
    normalizePlate
} from "../lib/admin"

// Datos del vehículo (ADM-02): identificador, patente y capacidad. El estado operativo se cambia aparte,
// porque cada cambio guarda su motivo. vehicle: vehículo a editar, o nada para registrar uno nuevo.
// onSubmit recibe los datos a enviar (en una edición, solo los que cambiaron).
export function VehicleForm({ vehicle, onSubmit, onSaved }) {
    const toast = useToast()
    const editing = Boolean(vehicle)
    const original = editing
        ? { code: vehicle.code, plate: vehicle.plate, capacity: String(vehicle.capacity) }
        : { code: "", plate: "", capacity: "" }
    const [form, setForm] = useState(original)
    const [errors, setErrors] = useState({})
    const [saving, setSaving] = useState(false)

    const update = (field) => (value) => setForm((current) => ({ ...current, [field]: value }))

    const values = { code: normalizeCode(form.code), plate: normalizePlate(form.plate), capacity: form.capacity.trim() }
    const changes = editing ? changedFields(values, original) : values
    const hasChanges = !editing || Object.keys(changes).length > 0

    const submit = async () => {
        const nextErrors = {}
        const capacity = Number(values.capacity)

        if (!VEHICLE_CODE_PATTERN.test(values.code)) {
            nextErrors.code = "Usa entre 1 y 10 letras o números, sin espacios ni guiones."
        }
        if (!PLATE_PATTERN.test(values.plate)) nextErrors.plate = "La patente debe tener entre 4 y 8 letras o números."
        if (!Number.isInteger(capacity) || capacity < 1 || capacity > MAX_CAPACITY) {
            nextErrors.capacity = `Indica un número entero entre 1 y ${MAX_CAPACITY}.`
        }

        if (Object.keys(nextErrors).length) {
            setErrors(nextErrors)
            return
        }

        const payload = { ...changes }
        if (payload.capacity !== undefined) payload.capacity = capacity

        setSaving(true)
        setErrors({})

        try {
            const response = await onSubmit(payload)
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
                label="Identificador del vehículo"
                icon="bus-outline"
                placeholder="Por ejemplo: BUS011"
                hint="Es el código que el pasajero escribe o lee del QR para vincularse. No se puede repetir."
                value={form.code}
                onChangeText={update("code")}
                error={errors.code}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={10}
            />
            <TextField
                label="Patente"
                icon="card-outline"
                placeholder="Por ejemplo: ABCD12"
                hint="Sin espacios ni guiones. No se puede repetir."
                value={form.plate}
                onChangeText={update("plate")}
                error={errors.plate}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={10}
            />
            <TextField
                label="Capacidad"
                icon="people-outline"
                placeholder="Pasajeros que puede llevar"
                value={form.capacity}
                onChangeText={update("capacity")}
                error={errors.capacity}
                keyboardType="number-pad"
                maxLength={3}
            />

            <Button
                title={editing ? "Guardar cambios" : "Registrar vehículo"}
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
    }
})
