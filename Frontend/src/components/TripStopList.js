import { StyleSheet, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { Badge } from "./Badge"
import { useTheme } from "../context/ThemeContext"

// Paraderos del viaje en curso en el orden del recorrido (VEH-01): los superados se ven atenuados
// y el próximo queda destacado. Usa el mismo riel que RouteStopList.
// stops: [{ id, position, code, name }]; lastStopPosition: último paradero superado.
// requestCounts (VEH-02): Map de posición a cantidad de paradas solicitadas en ese paradero.
export function TripStopList({ stops, lastStopPosition, color, requestCounts }) {
    const { colors } = useTheme()
    const nextIndex = stops.findIndex((stop) => stop.position > lastStopPosition)

    return (
        <View accessibilityLabel="Paraderos del viaje en orden">
            {stops.map((stop, index) => {
                const passed = stop.position <= lastStopPosition
                const isNext = index === nextIndex
                const requests = passed ? 0 : requestCounts?.get(stop.position) ?? 0
                const requestsLabel = requests === 1 ? "1 solicitud" : `${requests} solicitudes`
                const railColor = passed ? colors.borderStrong : color

                return (
                    <View
                        key={stop.id}
                        style={styles.row}
                        accessible
                        accessibilityLabel={
                            `${stop.name}${passed ? ", superado" : isNext ? ", próximo paradero" : ""}` +
                            `${requests ? `, ${requestsLabel}` : ""}`
                        }
                    >
                        <View style={styles.rail}>
                            <View
                                style={[
                                    styles.line,
                                    { backgroundColor: index === 0 ? "transparent" : passed || isNext ? colors.borderStrong : color }
                                ]}
                            />
                            <View
                                style={[
                                    styles.dot,
                                    {
                                        borderColor: railColor,
                                        backgroundColor: passed ? colors.surfaceAlt : isNext ? color : colors.surface
                                    }
                                ]}
                            >
                                {passed ? (
                                    <Ionicons name="checkmark" size={14} color={colors.muted} />
                                ) : (
                                    <AppText
                                        variant="caption"
                                        weight="bold"
                                        style={{ color: isNext ? "#FFFFFF" : colors.text, fontSize: 11 }}
                                    >
                                        {index + 1}
                                    </AppText>
                                )}
                            </View>
                            <View
                                style={[
                                    styles.line,
                                    { backgroundColor: index === stops.length - 1 ? "transparent" : passed ? colors.borderStrong : color }
                                ]}
                            />
                        </View>
                        <View style={styles.text}>
                            <AppText variant="label" tone={passed ? "muted" : "default"}>
                                {stop.name}
                            </AppText>
                            <AppText variant="caption" tone="muted">
                                {stop.code}
                            </AppText>
                        </View>
                        <View style={styles.badges}>
                            {requests > 0 && <Badge label={requestsLabel} tone="warning" />}
                            {isNext && <Badge label="Próximo" />}
                        </View>
                    </View>
                )
            })}
        </View>
    )
}

const styles = StyleSheet.create({
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 58
    },
    rail: {
        width: 28,
        alignItems: "center",
        alignSelf: "stretch"
    },
    line: {
        width: 3,
        flex: 1
    },
    dot: {
        width: 26,
        height: 26,
        borderRadius: 13,
        borderWidth: 3,
        alignItems: "center",
        justifyContent: "center"
    },
    text: {
        flex: 1,
        gap: 1
    },
    badges: {
        alignItems: "flex-end",
        gap: 4
    }
})
