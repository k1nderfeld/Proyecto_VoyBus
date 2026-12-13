import { StyleSheet, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { Badge } from "./Badge"
import { Button } from "./Button"
import { Card } from "./Card"
import { useTheme } from "../context/ThemeContext"
import { formatTime } from "../lib/format"

const statusTones = {
    sent: "primary",
    next: "warning",
    closed: "neutral"
}

const statusDescriptions = {
    sent: "Tu aviso quedó registrado y el conductor lo ve en su pantalla.",
    next: "Tu paradero es el siguiente del recorrido. Prepárate para bajar."
}

// Parada solicitada por el pasajero en su viaje (VIA-02). Sin solicitud, invita a elegir el paradero
// de destino; con una pendiente, muestra el paradero, su estado y permite cambiarlo o cancelarlo.
export function StopRequestCard({ request, onChoose, onCancel, cancelling = false }) {
    const { colors } = useTheme()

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

    return (
        <Card>
            <View style={styles.header}>
                <View style={[styles.icon, { backgroundColor: colors.successSoft }]}>
                    <Ionicons name="hand-left-outline" size={22} color={colors.success} />
                </View>
                <View style={styles.flex}>
                    <View style={styles.titleRow}>
                        <AppText variant="overline" tone="muted">
                            Tu parada
                        </AppText>
                        <Badge label={request.statusLabel} tone={statusTones[request.status] ?? "primary"} />
                    </View>
                    <AppText variant="subtitle">{stop.name}</AppText>
                    <AppText variant="caption" tone="muted">
                        {`${stop.code} · Solicitada a las ${formatTime(request.requestedAt)}`}
                    </AppText>
                </View>
            </View>
            {statusDescriptions[request.status] && (
                <AppText variant="caption" tone="soft">
                    {statusDescriptions[request.status]}
                </AppText>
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
    actions: {
        flexDirection: "row",
        gap: 10
    }
})
