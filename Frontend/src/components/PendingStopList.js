import { StyleSheet, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { Badge } from "./Badge"
import { useTheme } from "../context/ThemeContext"

// Paraderos con solicitudes de parada pendientes, en el orden del recorrido (VEH-02).
// Cada paradero aparece una vez con su cantidad de solicitudes; el próximo queda destacado.
// pending: lista "pending" de GET /api/driver/trips/current/stop-alerts.
export function PendingStopList({ pending }) {
    const { colors, radius } = useTheme()

    if (!pending.length) {
        return (
            <View style={styles.empty}>
                <Ionicons name="checkmark-circle-outline" size={20} color={colors.muted} />
                <AppText variant="caption" tone="muted" style={styles.flex}>
                    Por ahora no hay paradas solicitadas en los próximos paraderos.
                </AppText>
            </View>
        )
    }

    return (
        <View style={styles.list} accessibilityLabel="Paradas solicitadas en orden del recorrido">
            {pending.map((item) => (
                <View
                    key={item.stop.id}
                    accessible
                    accessibilityLabel={`${item.stop.name}, ${item.requestCountLabel}${item.isNext ? ", próximo paradero" : ""}`}
                    style={[
                        styles.row,
                        {
                            borderRadius: radius.md,
                            backgroundColor: item.isNext ? colors.warningSoft : colors.surfaceAlt
                        }
                    ]}
                >
                    <View style={[styles.count, { backgroundColor: item.isNext ? colors.warning : colors.primary }]}>
                        <AppText variant="label" weight="extrabold" style={{ color: colors.onPrimary }}>
                            {item.requestCount}
                        </AppText>
                    </View>
                    <View style={styles.flex}>
                        <AppText variant="label">{item.stop.name}</AppText>
                        <AppText variant="caption" tone="muted">
                            {`${item.stop.code} · ${item.requestCountLabel}`}
                        </AppText>
                    </View>
                    {item.isNext && <Badge label="Próximo" tone="warning" />}
                </View>
            ))}
        </View>
    )
}

const styles = StyleSheet.create({
    list: {
        gap: 8
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 10
    },
    count: {
        minWidth: 34,
        height: 34,
        borderRadius: 17,
        paddingHorizontal: 6,
        alignItems: "center",
        justifyContent: "center"
    },
    empty: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8
    },
    flex: {
        flex: 1,
        gap: 1
    }
})
