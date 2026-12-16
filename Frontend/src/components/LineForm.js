import { useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { Button } from "./Button"
import { LineBadge } from "./LineBadge"
import { Segmented } from "./Segmented"
import { TextField } from "./TextField"
import { useTheme } from "../context/ThemeContext"
import { useToast } from "../context/ToastContext"
import { changedFields, formErrorsFrom } from "../lib/admin"
import {
    COLOR_PATTERN,
    LINE_COLORS,
    LINE_STATUS_HINTS,
    LINE_STATUS_OPTIONS,
    normalizeNetworkCode,
    validateCode,
    validateName
} from "../lib/network"

// Datos de una línea (ADM-01): código, nombre, color y estado del servicio. line: línea a editar, o nada
// para crear una. onSubmit recibe los datos a enviar (en una edición, solo los que cambiaron).
export function LineForm({ line, onSubmit, onSaved }) {
    const toast = useToast()
    const editing = Boolean(line)
    const original = editing
        ? { code: line.code, name: line.name, color: line.color.toUpperCase(), status: line.status }
        : { code: "", name: "", color: LINE_COLORS[0], status: "active" }
    const [form, setForm] = useState(original)
    const [errors, setErrors] = useState({})
    const [saving, setSaving] = useState(false)

    const update = (field) => (value) => setForm((current) => ({ ...current, [field]: value }))

    const values = {
        code: normalizeNetworkCode(form.code),
        name: form.name.trim(),
        color: form.color.trim().toUpperCase(),
        status: form.status
    }
    const changes = editing ? changedFields(values, original) : values
    const hasChanges = !editing || Object.keys(changes).length > 0
    const validColor = COLOR_PATTERN.test(values.color)

    const submit = async () => {
        const nextErrors = {
            code: validateCode(values.code),
            name: validateName(values.name),
            color: validColor ? null : "Usa el formato #RRGGBB, por ejemplo #1E88E5."
        }

        if (Object.values(nextErrors).some(Boolean)) {
            setErrors(nextErrors)
            toast.error("Revisa los datos de la línea.")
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
                label="Código"
                icon="pricetag-outline"
                placeholder="Por ejemplo: 110"
                hint="Es el número o código que identifica la línea. No se puede repetir."
                value={form.code}
                onChangeText={update("code")}
                error={errors.code}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={10}
            />
            <TextField
                label="Nombre"
                icon="bus-outline"
                placeholder="Por ejemplo: Centro - Coloso"
                value={form.name}
                onChangeText={update("name")}
                error={errors.name}
                maxLength={80}
            />

            <View style={styles.group}>
                <AppText variant="label" tone="soft">
                    Color
                </AppText>
                <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel="Color de la línea">
                    {LINE_COLORS.map((color) => (
                        <ColorSwatch
                            key={color}
                            color={color}
                            selected={values.color === color}
                            onPress={() => update("color")(color)}
                        />
                    ))}
                </View>
                <View style={styles.colorRow}>
                    <TextField
                        style={styles.flex}
                        icon="color-palette-outline"
                        accessibilityLabel="Color en formato hexadecimal"
                        placeholder="#1E88E5"
                        value={form.color}
                        onChangeText={update("color")}
                        error={errors.color}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        maxLength={7}
                    />
                    <View style={styles.preview} accessibilityLabel="Vista previa de la línea">
                        <LineBadge code={values.code || "000"} color={validColor ? values.color : "#9E9E9E"} />
                    </View>
                </View>
            </View>

            <View style={styles.group}>
                <AppText variant="label" tone="soft">
                    Estado del servicio
                </AppText>
                <Segmented
                    options={LINE_STATUS_OPTIONS}
                    value={form.status}
                    onChange={update("status")}
                    accessibilityLabel="Estado del servicio"
                />
                <AppText variant="caption" tone="muted">
                    {LINE_STATUS_HINTS[form.status]}
                </AppText>
            </View>

            <Button
                title={editing ? "Guardar cambios" : "Crear línea"}
                icon={editing ? "save-outline" : "add"}
                onPress={submit}
                loading={saving}
                disabled={!hasChanges}
            />
        </View>
    )
}

function ColorSwatch({ color, selected, onPress }) {
    const { colors } = useTheme()

    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={`Color ${color}`}
            style={[
                styles.swatch,
                { backgroundColor: color, borderColor: selected ? colors.text : "transparent" }
            ]}
        >
            {selected && <Ionicons name="checkmark" size={18} color="#FFFFFF" />}
        </Pressable>
    )
}

const styles = StyleSheet.create({
    form: {
        gap: 16
    },
    group: {
        gap: 8
    },
    swatches: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8
    },
    swatch: {
        width: 34,
        height: 34,
        borderRadius: 17,
        borderWidth: 3,
        alignItems: "center",
        justifyContent: "center"
    },
    colorRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 12
    },
    preview: {
        paddingTop: 8
    },
    flex: {
        flex: 1
    }
})
