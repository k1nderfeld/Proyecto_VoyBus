import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from "react-native"
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context"
import { useTheme } from "../context/ThemeContext"

// Contenedor de cada pantalla: respeta el notch, evita que el teclado tape los campos
// y, con onRefresh, permite actualizar deslizando hacia abajo. footer queda fijo bajo el contenido,
// para que la acción principal de una lista larga esté siempre a la vista.
export function Screen({
    children,
    scroll = true,
    edges = ["top"],
    contentStyle,
    refreshing = false,
    onRefresh,
    keyboardShouldPersistTaps = "handled",
    footer
}) {
    const { colors, spacing } = useTheme()
    const insets = useSafeAreaInsets()

    const content = scroll ? (
        <ScrollView
            contentContainerStyle={[styles.content, { padding: spacing.lg, paddingBottom: spacing.xxl }, contentStyle]}
            keyboardShouldPersistTaps={keyboardShouldPersistTaps}
            refreshControl={
                onRefresh ? (
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
                ) : undefined
            }
        >
            {children}
        </ScrollView>
    ) : (
        <View style={[styles.fill, { padding: spacing.lg }, contentStyle]}>{children}</View>
    )

    return (
        <SafeAreaView edges={edges} style={[styles.fill, { backgroundColor: colors.background }]}>
            <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
                {content}
                {footer && (
                    <View
                        style={[
                            styles.footer,
                            {
                                padding: spacing.lg,
                                paddingBottom: spacing.lg + (edges.includes("bottom") ? 0 : insets.bottom),
                                backgroundColor: colors.surface,
                                borderTopColor: colors.border
                            }
                        ]}
                    >
                        <View style={styles.footerContent}>{footer}</View>
                    </View>
                )}
            </KeyboardAvoidingView>
        </SafeAreaView>
    )
}

const styles = StyleSheet.create({
    fill: {
        flex: 1
    },
    content: {
        flexGrow: 1,
        gap: 16,
        width: "100%",
        maxWidth: 640,
        alignSelf: "center"
    },
    footer: {
        borderTopWidth: 1
    },
    footerContent: {
        gap: 10,
        width: "100%",
        maxWidth: 640,
        alignSelf: "center"
    }
})
