import { Platform, Pressable, StyleSheet, View } from "react-native"
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { useTheme } from "../context/ThemeContext"
import { combineDateTime, toLocalDate, toLocalTime } from "../lib/shifts"
import { formatLongDate } from "../lib/format"

const icons = { date: "calendar-outline", time: "time-outline" }

// Campo de fecha ("AAAA-MM-DD") u hora ("HH:MM") con el selector del sistema. En Android se abre el
// diálogo nativo al tocar el campo; en iOS se muestra el selector compacto dentro del campo.
export function DateTimeInput({
    label,
    accessibilityLabel = label,
    mode = "date",
    value,
    onChange,
    error,
    hint,
    placeholder = mode === "date" ? "Elegir fecha" : "Elegir hora",
    minimumDate
}) {
    const { colors, radius, isDark } = useTheme()
    const pickerValue = value
        ? mode === "date"
            ? combineDateTime(value, "12:00")
            : combineDateTime(toLocalDate(new Date()), value)
        : new Date()

    const emit = (date) => onChange(mode === "date" ? toLocalDate(date) : toLocalTime(date))
    const text = value ? (mode === "date" ? formatLongDate(combineDateTime(value, "12:00")) : value) : placeholder

    const open = () =>
        DateTimePickerAndroid.open({
            value: pickerValue,
            mode,
            is24Hour: true,
            minimumDate,
            onChange: (event, date) => {
                if (event.type === "set" && date) emit(date)
            }
        })

    const box = [
        styles.box,
        { borderColor: error ? colors.danger : colors.border, borderRadius: radius.md, backgroundColor: colors.surface }
    ]

    return (
        <View style={styles.field}>
            {label && (
                <AppText variant="label" tone="soft">
                    {label}
                </AppText>
            )}
            {Platform.OS === "ios" ? (
                <View style={box}>
                    <Ionicons name={icons[mode]} size={19} color={colors.muted} />
                    <DateTimePicker
                        value={pickerValue}
                        mode={mode}
                        display="compact"
                        locale="es-CL"
                        themeVariant={isDark ? "dark" : "light"}
                        minimumDate={minimumDate}
                        onChange={(event, date) => date && emit(date)}
                        accessibilityLabel={accessibilityLabel}
                    />
                </View>
            ) : (
                <Pressable
                    onPress={open}
                    accessibilityRole="button"
                    accessibilityLabel={`${accessibilityLabel}: ${value ? text : "sin elegir"}`}
                    style={({ pressed }) => [box, { opacity: pressed ? 0.8 : 1 }]}
                >
                    <Ionicons name={icons[mode]} size={19} color={colors.muted} />
                    <AppText variant="body" tone={value ? "default" : "muted"} style={styles.text}>
                        {text}
                    </AppText>
                </Pressable>
            )}
            {error ? (
                <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
                    {error}
                </AppText>
            ) : hint ? (
                <AppText variant="caption" tone="muted">
                    {hint}
                </AppText>
            ) : null}
        </View>
    )
}

const styles = StyleSheet.create({
    field: {
        gap: 6,
        flex: 1
    },
    box: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        borderWidth: 1.5,
        paddingHorizontal: 14,
        minHeight: 52
    },
    text: {
        flex: 1
    }
})
