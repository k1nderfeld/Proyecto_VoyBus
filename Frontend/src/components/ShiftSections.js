import { StyleSheet, View } from "react-native"
import { AppText } from "./AppText"
import { Badge } from "./Badge"
import { Card } from "./Card"
import { Fact } from "./Fact"
import { LineBadge } from "./LineBadge"
import { useTheme } from "../context/ThemeContext"
import { formatTime } from "../lib/format"
import { complianceTone, formatDifference, formatTimeRange, vehicleStatusTone } from "../lib/driver"

// Secciones del detalle de un turno que comparten el conductor (VEH-03) y el administrador (ADM-03):
// cumplimiento del inicio y del término, viajes planificados frente a los realizados y estado del vehículo.

export function ShiftComplianceCard({ compliance }) {
    return (
        <Card>
            <AppText variant="subtitle">Cumplimiento</AppText>
            <ComplianceRow title="Inicio del turno" result={compliance.start} />
            <ComplianceRow title="Término del turno" result={compliance.end} />
            <AppText variant="caption" tone="muted">
                {`Se considera a tiempo con hasta ${compliance.toleranceMinutes} min de diferencia respecto de lo planificado.`}
            </AppText>
        </Card>
    )
}

export function ShiftTripsCard({ shift }) {
    const { compliance } = shift

    return (
        <Card>
            <View style={styles.cardHeader}>
                <AppText variant="subtitle">Viajes del turno</AppText>
                <AppText variant="caption" tone="muted">
                    {`${compliance.performedTrips} de ${compliance.plannedTrips} realizados`}
                </AppText>
            </View>
            {shift.plannedTrips.map((plannedTrip) => (
                <PlannedTripRow key={plannedTrip.id} plannedTrip={plannedTrip} />
            ))}
        </Card>
    )
}

// Estado del vehículo al recibirlo y al entregarlo, y la bitácora de cambios informados en el turno.
export function ShiftVehicleCard({ shift }) {
    const { vehicle, vehicleReception, vehicleDelivery, vehicleReports } = shift

    return (
        <Card>
            <AppText variant="subtitle">Vehículo</AppText>
            <Fact icon="bus-outline" label="Estado actual" value={`${vehicle.code} · Patente ${vehicle.plate}`}>
                <Badge label={vehicle.statusLabel} tone={vehicleStatusTone(vehicle.status)} />
            </Fact>
            <VehicleReportFact icon="log-in-outline" label="Al recibirlo" report={vehicleReception} />
            <VehicleReportFact icon="log-out-outline" label="Al entregarlo" report={vehicleDelivery} />

            {vehicleReports.length > 0 && (
                <View style={styles.logs}>
                    <AppText variant="overline" tone="muted">
                        Bitácora del turno
                    </AppText>
                    {vehicleReports.map((report) => (
                        <View key={report.id} style={styles.log}>
                            <AppText variant="caption" tone="muted">
                                {`${formatTime(report.reportedAt)} · ${report.sourceLabel}`}
                            </AppText>
                            <AppText variant="label">{report.statusLabel}</AppText>
                            {report.notes && (
                                <AppText variant="caption" tone="soft">
                                    {report.notes}
                                </AppText>
                            )}
                        </View>
                    ))}
                </View>
            )}
        </Card>
    )
}

// Hora planificada frente a la registrada, con el resultado y la diferencia en minutos.
function ComplianceRow({ title, result }) {
    const { colors, radius } = useTheme()
    const difference = formatDifference(result.differenceMinutes)

    return (
        <View style={[styles.box, { backgroundColor: colors.surfaceAlt, borderRadius: radius.md }]}>
            <View style={styles.cardHeader}>
                <AppText variant="label">{title}</AppText>
                <Badge label={result.statusLabel} tone={complianceTone(result.status)} />
            </View>
            <View style={styles.times}>
                <TimeValue label="Planificado" value={formatTime(result.plannedAt)} />
                <TimeValue label="Registrado" value={result.actualAt ? formatTime(result.actualAt) : "Sin registro"} />
            </View>
            {difference && (
                <AppText variant="caption" tone="soft">
                    {difference}
                </AppText>
            )}
        </View>
    )
}

function TimeValue({ label, value }) {
    return (
        <View style={styles.flex}>
            <AppText variant="caption" tone="muted">
                {label}
            </AppText>
            <AppText variant="label">{value}</AppText>
        </View>
    )
}

function PlannedTripRow({ plannedTrip }) {
    const { colors, radius } = useTheme()
    const { line, route, trip, compliance } = plannedTrip
    const difference = compliance && trip ? formatDifference(compliance.differenceMinutes) : null

    return (
        <View style={[styles.box, { backgroundColor: colors.surfaceAlt, borderRadius: radius.md }]}>
            <View style={styles.row}>
                <LineBadge code={line.code} color={line.color} />
                <View style={styles.flex}>
                    <AppText variant="label">{`Viaje ${plannedTrip.position} · ${route.directionLabel}`}</AppText>
                    <AppText variant="caption" tone="muted" numberOfLines={1}>
                        {route.name}
                    </AppText>
                </View>
                {compliance && <Badge label={compliance.statusLabel} tone={complianceTone(compliance.status)} />}
            </View>
            <View style={styles.times}>
                <TimeValue
                    label="Planificado"
                    value={
                        plannedTrip.plannedEndAt
                            ? formatTimeRange(plannedTrip.plannedStartAt, plannedTrip.plannedEndAt)
                            : `Desde las ${formatTime(plannedTrip.plannedStartAt)}`
                    }
                />
                <TimeValue
                    label="Realizado"
                    value={trip ? (trip.endedAt ? formatTimeRange(trip.startedAt, trip.endedAt) : `Desde las ${formatTime(trip.startedAt)}`) : "—"}
                />
            </View>
            {difference && (
                <AppText variant="caption" tone="soft">
                    {`Inicio: ${difference.charAt(0).toLowerCase()}${difference.slice(1)}`}
                </AppText>
            )}
        </View>
    )
}

function VehicleReportFact({ icon, label, report }) {
    if (!report) return <Fact icon={icon} label={label} value="Sin informar" />

    return (
        <Fact icon={icon} label={label}>
            <Badge label={report.statusLabel} tone={vehicleStatusTone(report.status)} />
            {report.notes && (
                <AppText variant="caption" tone="soft">
                    {report.notes}
                </AppText>
            )}
        </Fact>
    )
}

const styles = StyleSheet.create({
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10
    },
    flex: {
        flex: 1,
        gap: 2
    },
    cardHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8
    },
    box: {
        gap: 8,
        padding: 12
    },
    times: {
        flexDirection: "row",
        gap: 12
    },
    logs: {
        gap: 10
    },
    log: {
        gap: 2
    }
})
