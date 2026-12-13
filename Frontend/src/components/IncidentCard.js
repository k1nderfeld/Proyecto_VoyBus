import { StyleSheet, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { Badge } from "./Badge"
import { Card } from "./Card"
import { LineBadge } from "./LineBadge"
import { useTheme } from "../context/ThemeContext"
import { formatDateTime } from "../lib/format"
import { incidentStatusTone, vehicleStatusTone } from "../lib/driver"

const categoryIcons = { vehicle: "bus-outline", route: "map-outline" }

// Incidencia informada por el conductor (VEH-03): categoría, descripción, fecha, viaje en que ocurrió
// y, si se informó, el estado en que quedó el vehículo. Queda abierta hasta que el administrador la revise.
// compact=true la muestra sin tarjeta, para listarla dentro de otra (por ejemplo, el detalle del turno).
// En el panel (ADM-02), showDriver agrega quién la informó y children, las acciones del administrador.
export function IncidentCard({ incident, compact = false, showDriver = false, children }) {
    const { colors, radius } = useTheme()
    const { trip } = incident

    const content = (
        <>
            <View style={styles.header}>
                <View style={[styles.icon, { backgroundColor: colors.warningSoft, borderRadius: radius.sm }]}>
                    <Ionicons name={categoryIcons[incident.category] ?? "warning-outline"} size={18} color={colors.warning} />
                </View>
                <View style={styles.flex}>
                    <AppText variant="label">{`Incidencia del ${incident.categoryLabel.toLowerCase()}`}</AppText>
                    <AppText variant="caption" tone="muted">
                        {`${formatDateTime(incident.reportedAt)} · ${incident.vehicle.code}`}
                        {showDriver && incident.driver ? ` · ${incident.driver.name}` : ""}
                    </AppText>
                </View>
                <Badge label={incident.statusLabel} tone={incidentStatusTone(incident.status)} />
            </View>

            <AppText variant="body">{incident.description}</AppText>

            {(trip?.line || incident.vehicleStatus) && (
                <View style={styles.meta}>
                    {trip?.line && (
                        <View style={styles.trip}>
                            <LineBadge code={trip.line.code} color={trip.line.color} />
                            <AppText variant="caption" tone="soft" numberOfLines={1} style={styles.flex}>
                                {trip.route ? `${trip.route.directionLabel} · ${trip.route.name}` : trip.line.name}
                            </AppText>
                        </View>
                    )}
                    {incident.vehicleStatus && (
                        <Badge
                            label={`Vehículo: ${incident.vehicleStatusLabel.toLowerCase()}`}
                            tone={vehicleStatusTone(incident.vehicleStatus)}
                        />
                    )}
                </View>
            )}

            {children}
        </>
    )

    if (compact) return <View style={styles.compact}>{content}</View>

    return <Card>{content}</Card>
}

const styles = StyleSheet.create({
    header: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10
    },
    icon: {
        width: 34,
        height: 34,
        alignItems: "center",
        justifyContent: "center"
    },
    flex: {
        flex: 1,
        gap: 2
    },
    meta: {
        gap: 8
    },
    trip: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8
    },
    compact: {
        gap: 10
    }
})
