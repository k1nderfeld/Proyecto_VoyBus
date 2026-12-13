import { Pressable, StyleSheet, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { Badge } from "./Badge"
import { useTheme } from "../context/ThemeContext"

// Paraderos que el vehículo aún no supera, en el orden del recorrido, para elegir dónde bajarse (VIA-02).
// El número es la posición del paradero en el recorrido; el primero de la lista es el próximo.
// stops: [{ id, position, code, name }]; currentStopId: paradero de la solicitud pendiente, si la hay.
export function DestinationStopList({ stops, color, selectedId, currentStopId, onSelect }) {
    const { colors, radius } = useTheme()

    return (
        <View accessibilityRole="radiogroup" accessibilityLabel="Paraderos disponibles en orden del recorrido">
            {stops.map((stop, index) => {
                const selected = stop.id === selectedId
                const isCurrent = stop.id === currentStopId
                const isNext = index === 0

                return (
                    <Pressable
                        key={stop.id}
                        onPress={() => onSelect(stop.id)}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: selected }}
                        accessibilityLabel={
                            `Paradero ${stop.position}: ${stop.name}, ${stop.code}` +
                            `${isNext ? ", próximo paradero" : ""}${isCurrent ? ", tu parada actual" : ""}`
                        }
                        style={({ pressed }) => [
                            styles.row,
                            {
                                borderRadius: radius.md,
                                backgroundColor: selected ? colors.primarySoft : "transparent",
                                opacity: pressed ? 0.75 : 1
                            }
                        ]}
                    >
                        <View style={styles.rail}>
                            <View
                                style={[styles.line, { backgroundColor: index === 0 ? "transparent" : color }]}
                            />
                            <View
                                style={[
                                    styles.dot,
                                    { borderColor: color, backgroundColor: selected ? color : colors.surface }
                                ]}
                            >
                                <AppText
                                    variant="caption"
                                    weight="bold"
                                    style={{ color: selected ? "#FFFFFF" : colors.text, fontSize: 11 }}
                                >
                                    {stop.position}
                                </AppText>
                            </View>
                            <View
                                style={[
                                    styles.line,
                                    { backgroundColor: index === stops.length - 1 ? "transparent" : color }
                                ]}
                            />
                        </View>
                        <View style={styles.text}>
                            <AppText variant="label">{stop.name}</AppText>
                            <AppText variant="caption" tone="muted">
                                {stop.code}
                            </AppText>
                            {(isNext || isCurrent) && (
                                <View style={styles.badges}>
                                    {isNext && <Badge label="Próximo" tone="neutral" />}
                                    {isCurrent && <Badge label="Tu parada" tone="success" />}
                                </View>
                            )}
                        </View>
                        <Ionicons
                            name={selected ? "radio-button-on" : "radio-button-off"}
                            size={22}
                            color={selected ? colors.primary : colors.muted}
                        />
                    </Pressable>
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
        minHeight: 62,
        paddingRight: 12
    },
    rail: {
        width: 40,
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
        gap: 1,
        paddingVertical: 8
    },
    badges: {
        flexDirection: "row",
        gap: 6,
        marginTop: 4
    }
})
