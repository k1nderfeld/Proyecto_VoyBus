import { StyleSheet, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { Badge } from "./Badge"
import { Card } from "./Card"
import { useTheme } from "../context/ThemeContext"
import { formatDateTime } from "../lib/format"
import { notificationStyle } from "../lib/notifications"

const toneColors = {
    primary: ["primarySoft", "primary"],
    warning: ["warningSoft", "warning"],
    danger: ["dangerSoft", "danger"],
    success: ["successSoft", "success"]
}

// Un aviso de la lista (NTF-01): descripción breve, fecha y hora. Los no leídos se destacan con un punto.
// hasTarget indica si al tocarlo se abre la información relacionada. subjects: conductor o vehículo
// relacionado ({ label, icon }), que se muestra en los avisos del administrador (NTF-03).
export function NotificationCard({ notification, read, hasTarget, subjects = null, onPress }) {
    const { colors } = useTheme()
    const { icon, tone } = notificationStyle(notification.type)
    const [background, color] = toneColors[tone] ?? toneColors.primary

    return (
        <Card
            onPress={onPress}
            accessibilityLabel={`${read ? "" : "No leído. "}${notification.title}. ${notification.message.replace(/\.$/, "")}. ${subjects ? `${subjects.label}. ` : ""}${formatDateTime(notification.createdAt)}`}
            style={read ? null : { borderColor: colors.primary }}
        >
            <View style={styles.row}>
                <View style={[styles.icon, { backgroundColor: colors[background] }]}>
                    <Ionicons name={icon} size={20} color={colors[color]} />
                </View>
                <View style={styles.text}>
                    <View style={styles.titleRow}>
                        <AppText variant="label" weight={read ? "semibold" : "bold"} style={styles.flex}>
                            {notification.title}
                        </AppText>
                        {!read && <View style={[styles.dot, { backgroundColor: colors.primary }]} />}
                    </View>
                    <AppText variant="caption" tone="soft">
                        {notification.message}
                    </AppText>
                    {subjects && (
                        <View style={styles.subjects}>
                            <Ionicons name={subjects.icon} size={13} color={colors.muted} />
                            <AppText variant="caption" tone="muted" weight="semibold" style={styles.flex}>
                                {subjects.label}
                            </AppText>
                        </View>
                    )}
                    <View style={styles.meta}>
                        <AppText variant="caption" tone="muted">
                            {formatDateTime(notification.createdAt)}
                        </AppText>
                        {notification.ongoing && <Badge label="Vigente" tone="warning" />}
                    </View>
                </View>
                {hasTarget && <Ionicons name="chevron-forward" size={18} color={colors.muted} />}
            </View>
        </Card>
    )
}

const styles = StyleSheet.create({
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12
    },
    icon: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: "center",
        justifyContent: "center",
        alignSelf: "flex-start"
    },
    text: {
        flex: 1,
        gap: 3
    },
    titleRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8
    },
    flex: {
        flex: 1
    },
    dot: {
        width: 9,
        height: 9,
        borderRadius: 5
    },
    subjects: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5
    },
    meta: {
        flexDirection: "row",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 8
    }
})
