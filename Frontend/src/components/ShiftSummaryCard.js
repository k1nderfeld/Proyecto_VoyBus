import { StyleSheet, View } from "react-native"
import { router } from "expo-router"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { Badge } from "./Badge"
import { Card } from "./Card"
import { useTheme } from "../context/ThemeContext"
import { formatDate } from "../lib/format"
import { complianceTone, formatTimeRange, shiftStatusTone } from "../lib/driver"

// Un turno en la lista de turnos del conductor (VEH-03): fecha, horario, vehículo, estado y el
// resumen de su cumplimiento. Al tocarlo se abre el detalle.
export function ShiftSummaryCard({ shift }) {
    const { colors } = useTheme()
    const { compliance, vehicle } = shift
    const justifiable = compliance.start.canJustify || compliance.end.canJustify
    const pendingJustification =
        (compliance.start.canJustify && !compliance.start.justification) ||
        (compliance.end.canJustify && !compliance.end.justification)
    // Resultados ya conocidos del inicio y del término; los pendientes no se muestran.
    const results = [compliance.start, compliance.end].filter((result) => result.status !== "pending")

    return (
        <Card
            onPress={() => router.push(`/conductor/turnos/${shift.id}`)}
            accessibilityLabel={`Turno del ${formatDate(shift.plannedStartAt)}, ${shift.statusLabel}`}
        >
            <View style={styles.header}>
                <View style={styles.flex}>
                    <AppText variant="label">{formatDate(shift.plannedStartAt)}</AppText>
                    <AppText variant="caption" tone="muted">
                        {`${formatTimeRange(shift.plannedStartAt, shift.plannedEndAt)} · ${vehicle.code}`}
                    </AppText>
                </View>
                <Badge label={shift.statusLabel} tone={shiftStatusTone(shift.status)} />
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </View>

            {results.length > 0 && (
                <View style={styles.badges}>
                    {results.map((result) => (
                        <Badge key={result.statusLabel} label={result.statusLabel} tone={complianceTone(result.status)} />
                    ))}
                </View>
            )}

            <View style={styles.meta}>
                <Ionicons name="bus-outline" size={15} color={colors.muted} />
                <AppText variant="caption" tone="soft" style={styles.flex}>
                    {tripsSummary(compliance)}
                </AppText>
            </View>

            {justifiable && (
                <AppText variant="caption" tone={pendingJustification ? "warning" : "muted"}>
                    {pendingJustification ? "Falta justificar el incumplimiento" : "Incumplimiento justificado"}
                </AppText>
            )}
        </Card>
    )
}

const tripsSummary = ({ plannedTrips, performedTrips, lateTrips, notPerformedTrips }) => {
    const parts = [`${performedTrips} de ${plannedTrips} ${plannedTrips === 1 ? "viaje realizado" : "viajes realizados"}`]

    if (lateTrips) parts.push(`${lateTrips} con atraso`)
    if (notPerformedTrips) parts.push(`${notPerformedTrips} no ${notPerformedTrips === 1 ? "realizado" : "realizados"}`)

    return parts.join(" · ")
}

const styles = StyleSheet.create({
    header: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10
    },
    flex: {
        flex: 1,
        gap: 2
    },
    badges: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6
    },
    meta: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6
    }
})
