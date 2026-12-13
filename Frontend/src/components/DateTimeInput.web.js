import { useState } from "react"
import { StyleSheet, View } from "react-native"
import { AppText } from "./AppText"
import { useTheme } from "../context/ThemeContext"
import { toLocalDate } from "../lib/shifts"

// Versión web del campo de fecha u hora: usa los controles del navegador, que ya entregan
// los valores en el formato "AAAA-MM-DD" y "HH:MM" y muestran su propio ícono.
export function DateTimeInput({ label, accessibilityLabel = label, mode = "date", value, onChange, error, hint, minimumDate }) {
    const { colors, fonts, radius, isDark } = useTheme()
    const [focused, setFocused] = useState(false)

    return (
        <View style={styles.field}>
            {label && (
                <AppText variant="label" tone="soft">
                    {label}
                </AppText>
            )}
            <View
                style={[
                    styles.box,
                    {
                        borderColor: error ? colors.danger : focused ? colors.primary : colors.border,
                        borderRadius: radius.md,
                        backgroundColor: colors.surface
                    }
                ]}
            >
                <input
                    type={mode}
                    value={value ?? ""}
                    min={mode === "date" && minimumDate ? toLocalDate(minimumDate) : undefined}
                    aria-label={accessibilityLabel}
                    aria-invalid={Boolean(error)}
                    onChange={(event) => onChange(event.target.value)}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    style={{
                        flex: 1,
                        minWidth: 0,
                        border: "none",
                        outline: "none",
                        background: "transparent",
                        color: colors.text,
                        fontFamily: fonts.regular,
                        fontSize: 15,
                        padding: "12px 0",
                        colorScheme: isDark ? "dark" : "light"
                    }}
                />
            </View>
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
    }
})
