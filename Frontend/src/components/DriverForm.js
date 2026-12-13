import { useState } from "react"
import { StyleSheet, View } from "react-native"
import { AppText } from "./AppText"
import { Button } from "./Button"
import { PasswordChecklist } from "./PasswordChecklist"
import { TextField } from "./TextField"
import { useToast } from "../context/ToastContext"
import { DRIVER_CODE_PATTERN, changedFields, formErrorsFrom } from "../lib/admin"
import { isEmail, isPhone, isValidPassword, passwordChecks } from "../lib/validation"

const emptyDriver = { name: "", driverCode: "", email: "", phone: "" }

// Datos del conductor (ADM-02): nombre, identificador y contacto. Al registrarlo se define además su
// contraseña inicial, que el conductor puede cambiar después. Debe tener un correo o un teléfono.
// driver: conductor a editar, o nada para registrar uno nuevo. onSubmit recibe los datos a enviar
// (en una edición, solo los que cambiaron) y devuelve la respuesta del backend.
export function DriverForm({ driver, onSubmit, onSaved }) {
    const toast = useToast()
    const editing = Boolean(driver)
    const original = editing
        ? { name: driver.name, driverCode: driver.driverCode, email: driver.email ?? "", phone: driver.phone ?? "" }
        : emptyDriver
    const [form, setForm] = useState({ ...original, password: "" })
    const [errors, setErrors] = useState({})
    const [saving, setSaving] = useState(false)
    const checks = passwordChecks(form.password)

    const update = (field) => (value) => setForm((current) => ({ ...current, [field]: value }))

    const values = {
        name: form.name.trim(),
        driverCode: form.driverCode.trim().toUpperCase(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim()
    }
    const changes = editing ? changedFields(values, original) : values
    const hasChanges = !editing || Object.keys(changes).length > 0

    const submit = async () => {
        const nextErrors = {}

        if (values.name.length < 2 || values.name.length > 80) nextErrors.name = "El nombre debe tener entre 2 y 80 caracteres."
        if (!DRIVER_CODE_PATTERN.test(values.driverCode)) {
            nextErrors.driverCode = "Usa entre 3 y 20 letras, números, puntos o guiones."
        }
        if (values.email && !isEmail(values.email)) nextErrors.email = "Ingresa un correo electrónico válido."
        if (values.phone && !isPhone(values.phone)) nextErrors.phone = "Ingresa un teléfono con entre 8 y 15 dígitos."
        if (!values.email && !values.phone) nextErrors.email = "Indica un correo electrónico o un teléfono."
        if (!editing && !isValidPassword(form.password)) nextErrors.password = "La contraseña no cumple con los requisitos."

        if (Object.keys(nextErrors).length) {
            setErrors(nextErrors)
            return
        }

        setSaving(true)
        setErrors({})

        try {
            const response = await onSubmit(editing ? changes : { ...values, password: form.password })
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
                icon="person-outline"
                placeholder="Nombre y apellido"
                value={form.name}
                onChangeText={update("name")}
                error={errors.name}
                maxLength={80}
                autoComplete="off"
            />
            <TextField
                label="Identificador del conductor"
                icon="id-card-outline"
                placeholder="Por ejemplo: CON-011"
                hint="Código interno de la empresa. No se puede repetir."
                value={form.driverCode}
                onChangeText={update("driverCode")}
                error={errors.driverCode}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={20}
            />

            <View style={styles.group}>
                <AppText variant="label">Contacto</AppText>
                <AppText variant="caption" tone="muted">
                    Indica al menos uno. El conductor inicia sesión con su correo o su teléfono.
                </AppText>
            </View>
            <TextField
                label="Correo electrónico"
                icon="mail-outline"
                placeholder="conductor@correo.cl"
                value={form.email}
                onChangeText={update("email")}
                error={errors.email}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={120}
            />
            <TextField
                label="Teléfono"
                icon="call-outline"
                placeholder="+56912345678"
                value={form.phone}
                onChangeText={update("phone")}
                error={errors.phone}
                keyboardType="phone-pad"
                maxLength={16}
            />

            {!editing && (
                <>
                    <TextField
                        label="Contraseña inicial"
                        icon="lock-closed-outline"
                        placeholder="Contraseña para su primer ingreso"
                        hint="Entrégala al conductor; podrá cambiarla desde su perfil."
                        value={form.password}
                        onChangeText={update("password")}
                        error={errors.password}
                        secure
                        autoCapitalize="none"
                        autoComplete="new-password"
                    />
                    <PasswordChecklist
                        items={[
                            { label: "Entre 8 y 15 caracteres", met: checks.length },
                            { label: "Una letra mayúscula", met: checks.upper },
                            { label: "Una letra minúscula", met: checks.lower },
                            { label: "Un número", met: checks.number },
                            { label: "Un símbolo", met: checks.symbol }
                        ]}
                    />
                </>
            )}

            <Button
                title={editing ? "Guardar cambios" : "Registrar conductor"}
                icon={editing ? "save-outline" : "person-add-outline"}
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
        gap: 2
    }
})
