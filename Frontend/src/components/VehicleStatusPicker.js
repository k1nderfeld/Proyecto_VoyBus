import { Pressable, StyleSheet, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { TextField } from "./TextField"
import { useTheme } from "../context/ThemeContext"
import { DRIVER_VEHICLE_STATUSES, NOTES_MAX_LENGTH, vehicleStatusNeedsNotes } from "../lib/driver"

const statusIcons = {
    operational: "checkmark-circle",
    operational_with_notes: "alert-circle",
    maintenance: "construct",
    out_of_service: "close-circle"
}

const statusColors = {
    operational: "success",
    operational_with_notes: "warning",
    maintenance: "warning",
    out_of_service: "danger"
}

// Estado del vehículo informado por el conductor (VEH-03): al iniciar o terminar el turno, o junto
// con una incidencia. Salvo "Operativo", pide describir el problema.
// notesLabel permite cambiar la etiqueta del campo; withNotes=false oculta el campo (la incidencia
// usa su propia descripción).
// El administrador (ADM-02) usa options con los cuatro estados y alwaysNotes, porque siempre indica
// el motivo del cambio.
export function VehicleStatusPicker({
    value,
    onChange,
    notes,
    onNotesChange,
    errors = {},
    withNotes = true,
    notesLabel = "Observaciones",
    options = DRIVER_VEHICLE_STATUSES,
    alwaysNotes = false,
    notesHint,
    notesPlaceholder
}) {
    const { colors, radius } = useTheme()
    const notesRequired = alwaysNotes || vehicleStatusNeedsNotes(value)

    return (
        <View style={styles.wrapper}>
            <View accessibilityRole="radiogroup" accessibilityLabel="Estado del vehículo" style={styles.options}>
                {options.map((option) => {
                    const selected = option.value === value
                    const tone = colors[statusColors[option.value]]

                    return (
                        <Pressable
                            key={option.value}
                            onPress={() => onChange(option.value)}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: selected }}
                            accessibilityLabel={`${option.label}. ${option.description}`}
                            style={({ pressed }) => [
                                styles.option,
                                {
                                    borderRadius: radius.md,
                                    borderColor: selected ? tone : colors.border,
                                    backgroundColor: selected ? colors.surfaceAlt : colors.surface,
                                    opacity: pressed ? 0.85 : 1
                                }
                            ]}
                        >
                            <Ionicons name={statusIcons[option.value]} size={24} color={tone} />
                            <View style={styles.text}>
                                <AppText variant="label">{option.label}</AppText>
                                <AppText variant="caption" tone="muted">
                                    {option.description}
                                </AppText>
                            </View>
                            <Ionicons
                                name={selected ? "radio-button-on" : "radio-button-off"}
                                size={20}
                                color={selected ? tone : colors.muted}
                            />
                        </Pressable>
                    )
                })}
            </View>
            {errors.vehicleStatus && (
                <AppText variant="caption" tone="danger">
                    {errors.vehicleStatus}
                </AppText>
            )}

            {withNotes && (
                <TextField
                    label={notesRequired ? notesLabel : `${notesLabel} (opcional)`}
                    value={notes}
                    onChangeText={onNotesChange}
                    error={errors.notes}
                    hint={notesHint ?? (notesRequired ? "Describe el problema del vehículo." : undefined)}
                    placeholder={
                        notesPlaceholder ??
                        (notesRequired ? "Por ejemplo: luz de freno trasera quemada" : "Algo que el administrador deba saber")
                    }
                    multiline
                    maxLength={NOTES_MAX_LENGTH}
                />
            )}
        </View>
    )
}

const styles = StyleSheet.create({
    wrapper: {
        gap: 12
    },
    options: {
        gap: 8
    },
    option: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 12,
        borderWidth: 1.5
    },
    text: {
        flex: 1,
        gap: 2
    }
})
