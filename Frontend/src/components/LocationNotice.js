import { Linking, Platform, StyleSheet, View } from "react-native"
import { AppText } from "./AppText"
import { Button } from "./Button"
import { Notice } from "./States"

// Aviso cuando la ubicación del teléfono no está disponible (VEH-01, RNF-12): explica qué falta
// y ofrece abrir los ajustes del teléfono o volver a intentarlo.
export function LocationNotice({ title = "Ubicación no disponible", message, onRetry }) {
    return (
        <Notice tone="danger" title={title}>
            <AppText variant="caption" tone="soft">
                {message}
            </AppText>
            <View style={styles.actions}>
                {Platform.OS !== "web" && (
                    <Button
                        title="Abrir ajustes"
                        size="sm"
                        variant="secondary"
                        icon="settings-outline"
                        onPress={() => Linking.openSettings()}
                    />
                )}
                {onRetry && <Button title="Reintentar" size="sm" variant="secondary" icon="refresh" onPress={onRetry} />}
            </View>
        </Notice>
    )
}

const styles = StyleSheet.create({
    actions: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
        marginTop: 8
    }
})
