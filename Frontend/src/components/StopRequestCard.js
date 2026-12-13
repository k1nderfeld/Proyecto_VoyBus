import { StyleSheet, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { Badge } from "./Badge"
import { Button } from "./Button"
import { Card } from "./Card"
import { Fact } from "./Fact"
import { StopRequestStatus } from "./StopRequestStatus"
import { useTheme } from "../context/ThemeContext"
import { formatTime } from "../lib/format"
import { formatDistance } from "../lib/geo"
import { stopRequestTone } from "../lib/passengerTrip"

// Bajo esta distancia no se muestra la cifra exacta: la ubicación del vehículo tiene un margen de error.
const NEAR_METERS = 50

const statusDescriptions = {
    sent: "Tu aviso quedó registrado y el conductor lo ve en su pantalla.",
    next: "Tu paradero es el siguiente del recorrido. Prepárate para bajar."
}

// Parada solicitada por el pasajero en su viaje. Sin solicitud, invita a elegir el paradero de destino
// (VIA-02). Con una pendiente, muestra el paradero, el estado del aviso y el avance del vehículo hacia
// él, y permite cambiarlo o cancelarlo; cerrada, muestra el motivo del cierre (VIA-03).
// tracking: respuesta de GET /trips/links/active/tracking, o null si aún no hay datos.
export function StopRequestCard({ tracking, onChoose, onCancel, cancelling = false }) {
    const { colors } = useTheme()
    const request = tracking?.request ?? null

    if (!request) {
        return (
            <Card>
                <View style={styles.header}>
                    <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
                        <Ionicons name="flag-outline" size={22} color={colors.primary} />
                    </View>
                    <View style={styles.flex}>
                        <AppText variant="subtitle">¿Dónde te bajas?</AppText>
                        <AppText variant="caption" tone="muted">
                            Elige tu paradero y avisa al conductor que necesitas bajar.
                        </AppText>
                    </View>
                </View>
                <Button title="Elegir mi paradero" icon="flag-outline" onPress={onChoose} />
            </Card>
        )
    }

    const { stop } = request
    const closed = request.status === "closed"
    const { progress, nextStop } = tracking

    return (
        <Card>
            <View style={styles.header}>
                <View style={[styles.icon, { backgroundColor: closed ? colors.surfaceAlt : colors.successSoft }]}>
                    <Ionicons
                        name={closed ? "flag-outline" : "hand-left-outline"}
                        size={22}
                        color={closed ? colors.muted : colors.success}
                    />
                </View>
                <View style={styles.flex}>
                    <View style={styles.titleRow}>
                        <AppText variant="overline" tone="muted">
                            {closed ? "Tu última solicitud" : "Tu parada"}
                        </AppText>
                        <Badge label={request.statusLabel} tone={stopRequestTone(request.status)} />
                    </View>
                    <AppText variant="subtitle">{stop.name}</AppText>
                    <AppText variant="caption" tone="muted">
                        {`${stop.code} · Solicitada a las ${formatTime(request.requestedAt)}`}
                    </AppText>
                </View>
            </View>

            <StopRequestStatus request={request} />

            {closed ? (
                <>
                    <View style={[styles.reason, { backgroundColor: colors.surfaceAlt }]}>
                        <AppText variant="caption" tone="muted">
                            {`Se cerró a las ${formatTime(request.closedAt)}`}
                        </AppText>
                        <AppText variant="label">{request.closeReasonLabel}</AppText>
                    </View>
                    <Button
                        title={request.closeReason === "cancelled" ? "Elegir mi paradero" : "Elegir otro paradero"}
                        variant="secondary"
                        icon="flag-outline"
                        onPress={onChoose}
                    />
                </>
            ) : (
                <>
                    {statusDescriptions[request.status] && (
                        <AppText variant="caption" tone="soft">
                            {statusDescriptions[request.status]}
                        </AppText>
                    )}
                    {progress.stopsToRequestedStop != null && (
                        <Fact
                            icon="git-commit-outline"
                            label="Paraderos hasta tu destino"
                            value={
                                progress.stopsToRequestedStop === 1
                                    ? "Tu paradero es el próximo"
                                    : `${progress.stopsToRequestedStop} paraderos, incluido el tuyo`
                            }
                        />
                    )}
                    {progress.distanceToRequestedStopMeters != null && (
                        <Fact
                            icon="navigate-outline"
                            label="Distancia del vehículo a tu paradero"
                            value={
                                progress.distanceToRequestedStopMeters < NEAR_METERS
                                    ? `Menos de ${NEAR_METERS} m`
                                    : `${formatDistance(progress.distanceToRequestedStopMeters)} en línea recta`
                            }
                        />
                    )}
                    {nextStop && nextStop.id !== stop.id && (
                        <Fact icon="location-outline" label="Próximo paradero" value={`${nextStop.name} · ${nextStop.code}`} />
                    )}
                    <View style={styles.actions}>
                        <Button
                            title="Cambiar"
                            accessibilityLabel="Cambiar paradero"
                            variant="secondary"
                            size="sm"
                            icon="swap-vertical-outline"
                            onPress={onChoose}
                            disabled={cancelling}
                            style={styles.flex}
                        />
                        <Button
                            title="Cancelar"
                            accessibilityLabel="Cancelar solicitud de parada"
                            variant="danger"
                            size="sm"
                            icon="close-circle-outline"
                            onPress={onCancel}
                            loading={cancelling}
                            style={styles.flex}
                        />
                    </View>
                </>
            )}

            {tracking.notice && (
                <View style={styles.notice}>
                    <Ionicons name="information-circle-outline" size={16} color={colors.muted} />
                    <AppText variant="caption" tone="muted" style={styles.flex}>
                        {tracking.notice}
                    </AppText>
                </View>
            )}
        </Card>
    )
}

const styles = StyleSheet.create({
    header: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12
    },
    icon: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center"
    },
    flex: {
        flex: 1,
        gap: 2
    },
    titleRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8
    },
    reason: {
        borderRadius: 12,
        padding: 12,
        gap: 2
    },
    actions: {
        flexDirection: "row",
        gap: 10
    },
    notice: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 6
    }
})
