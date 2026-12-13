import { StyleSheet, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { Badge } from "./Badge"
import { useTheme } from "../context/ThemeContext"
import { formatDateTime } from "../lib/format"
import { vehicleStatusTone } from "../lib/driver"

const roleLabels = { admin: "Administrador", driver: "Conductor" }

// Un cambio de estado del vehículo (ADM-02): estado anterior y nuevo, fecha, responsable, origen
// (inicio o término de turno, incidencia o administrador) y el motivo u observaciones.
// showVehicle agrega el vehículo, para listas de varios vehículos.
export function StatusChangeItem({ change, showVehicle = false }) {
    const { colors } = useTheme()
    const changed = change.previousStatus && change.previousStatus !== change.status
    const reporter = change.reportedBy
        ? `${change.reportedBy.name} (${(roleLabels[change.reportedBy.role] ?? change.reportedBy.role).toLowerCase()})`
        : "Sistema"

    return (
        <View style={styles.item}>
            <View style={styles.statusRow}>
                {changed && (
                    <>
                        <Badge label={change.previousStatusLabel} tone="neutral" />
                        <Ionicons name="arrow-forward" size={14} color={colors.muted} accessibilityLabel="cambió a" />
                    </>
                )}
                <Badge label={change.statusLabel} tone={vehicleStatusTone(change.status)} />
            </View>
            <AppText variant="caption" tone="muted">
                {[showVehicle && change.vehicle ? change.vehicle.code : null, formatDateTime(change.reportedAt), change.sourceLabel]
                    .filter(Boolean)
                    .join(" · ")}
            </AppText>
            <AppText variant="caption" tone="soft">
                {`Responsable: ${reporter}`}
            </AppText>
            {change.notes ? <AppText variant="body">{change.notes}</AppText> : null}
        </View>
    )
}

const styles = StyleSheet.create({
    item: {
        gap: 6
    },
    statusRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 6
    }
})
