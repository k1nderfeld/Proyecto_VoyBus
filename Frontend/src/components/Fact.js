import { StyleSheet, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { useTheme } from "../context/ThemeContext"

// Dato con ícono, etiqueta y valor (por ejemplo "Vehículo: BUS002"). Con children se muestra
// contenido adicional bajo el valor, como un Badge.
export function Fact({ icon, label, value, children }) {
    const { colors } = useTheme()

    return (
        <View style={styles.fact}>
            <Ionicons name={icon} size={17} color={colors.muted} />
            <View style={styles.text}>
                <AppText variant="caption" tone="muted">
                    {label}
                </AppText>
                {value != null && <AppText variant="label">{value}</AppText>}
                {children}
            </View>
        </View>
    )
}

const styles = StyleSheet.create({
    fact: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10
    },
    text: {
        flex: 1,
        gap: 2
    }
})
