import { useEffect, useRef, useState } from "react"
import { Animated, Platform, Pressable, StyleSheet, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { useTheme } from "../context/ThemeContext"

const VISIBLE_MS = 10000

const requestCountLabel = (count) => (count === 1 ? "1 solicitud" : `${count} solicitudes`)

// Aviso de una nueva solicitud de parada en la pantalla del viaje (VEH-02). Aparece sobre el borde
// inferior, sin tapar el mapa ni pedir confirmación, y se oculta solo. Tocarlo lo cierra antes.
export function StopAlertBanner({ alert, onDismiss }) {
    const { colors, radius } = useTheme()
    const insets = useSafeAreaInsets()
    const [opacity] = useState(() => new Animated.Value(0))
    const alertId = alert?.id

    useEffect(() => {
        if (alertId == null) return undefined

        opacity.setValue(0)
        Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: Platform.OS !== "web" }).start()
        const timer = setTimeout(onDismiss, VISIBLE_MS)

        return () => clearTimeout(timer)
    }, [alertId, opacity, onDismiss])

    // Si se sale de la pantalla antes de que se oculte, el aviso no vuelve a aparecer al regresar.
    const dismissRef = useRef(onDismiss)

    useEffect(() => {
        dismissRef.current = onDismiss
    }, [onDismiss])

    useEffect(() => () => dismissRef.current?.(), [])

    if (!alert) return null

    const [first] = alert.alerts
    const several = alert.alerts.length > 1

    return (
        <Animated.View pointerEvents="box-none" style={[styles.wrapper, { bottom: insets.bottom + 16, opacity }]}>
            <Pressable
                onPress={onDismiss}
                accessibilityRole="alert"
                accessibilityLiveRegion="assertive"
                accessibilityLabel={`${alert.message} Toca para cerrar el aviso.`}
                style={[
                    styles.banner,
                    {
                        backgroundColor: colors.surface,
                        borderColor: colors.warning,
                        borderRadius: radius.lg,
                        shadowColor: colors.shadow
                    }
                ]}
            >
                <View style={[styles.icon, { backgroundColor: colors.warning }]}>
                    <Ionicons name="hand-left" size={22} color={colors.onPrimary} />
                </View>
                <View style={styles.text}>
                    <AppText variant="overline" tone="warning">
                        {several ? "Paradas solicitadas" : "Parada solicitada"}
                    </AppText>
                    <AppText variant="subtitle" numberOfLines={2}>
                        {several ? alert.alerts.map((item) => item.stop.name).join(", ") : first.stop.name}
                    </AppText>
                    {!several && (
                        <AppText variant="caption" tone="soft">
                            {`${first.stop.code} · ${requestCountLabel(first.requestCount)}`}
                        </AppText>
                    )}
                </View>
                <Ionicons name="close" size={20} color={colors.muted} />
            </Pressable>
        </Animated.View>
    )
}

const styles = StyleSheet.create({
    wrapper: {
        position: "absolute",
        left: 16,
        right: 16,
        alignItems: "center"
    },
    banner: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 14,
        borderWidth: 2,
        width: "100%",
        maxWidth: 608,
        shadowOpacity: 0.2,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
        elevation: 8
    },
    icon: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center"
    },
    text: {
        flex: 1,
        gap: 2
    }
})
