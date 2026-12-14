import { Pressable, StyleSheet, View } from "react-native"
import { router } from "expo-router"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { useNotifications } from "../context/NotificationsContext"
import { useTheme } from "../context/ThemeContext"
import { unreadLabel } from "../lib/notifications"

// Acceso a la pantalla de avisos con la cantidad sin leer (NTF-01, NTF-02 y NTF-03). No se muestra a quien no
// recibe avisos, por ejemplo un invitado que aún no se vincula a un vehículo.
export function NotificationBell() {
    const { colors } = useTheme()
    const { available, unreadCount } = useNotifications()

    if (!available) return null

    const countLabel = unreadCount > 99 ? "99+" : String(unreadCount)

    return (
        <Pressable
            onPress={() => router.push("/avisos")}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={unreadCount ? `Avisos, ${unreadLabel(unreadCount)}` : "Avisos"}
            style={({ pressed }) => [
                styles.button,
                { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.7 : 1 }
            ]}
        >
            <Ionicons name={unreadCount ? "notifications" : "notifications-outline"} size={20} color={colors.text} />
            {unreadCount > 0 && (
                <View style={[styles.badge, { backgroundColor: colors.danger, borderColor: colors.background }]}>
                    <AppText variant="caption" weight="bold" style={styles.badgeText}>
                        {countLabel}
                    </AppText>
                </View>
            )}
        </Pressable>
    )
}

const styles = StyleSheet.create({
    button: {
        width: 40,
        height: 40,
        borderRadius: 20,
        borderWidth: 1,
        alignItems: "center",
        justifyContent: "center"
    },
    badge: {
        position: "absolute",
        top: -4,
        right: -4,
        minWidth: 20,
        height: 20,
        borderRadius: 10,
        borderWidth: 2,
        paddingHorizontal: 4,
        alignItems: "center",
        justifyContent: "center"
    },
    badgeText: {
        color: "#FFFFFF",
        fontSize: 10.5,
        lineHeight: 13
    }
})
