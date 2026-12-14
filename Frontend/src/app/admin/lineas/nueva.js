import { StyleSheet, View } from "react-native"
import { router } from "expo-router"
import { AppText } from "../../../components/AppText"
import { LineForm } from "../../../components/LineForm"
import { RequireAuth } from "../../../components/RequireAuth"
import { Screen } from "../../../components/Screen"
import { ScreenHeader } from "../../../components/ScreenHeader"
import { api } from "../../../api/client"

// Creación de una línea (ADM-01). Después se le agregan sus recorridos de ida y regreso desde el detalle.
export default function NewLineScreen() {
    return (
        <RequireAuth adminOnly title="Crear línea" fallback="/admin/lineas">
            <Screen>
                <ScreenHeader title="Crear línea" fallback="/admin/lineas" />
                <View style={styles.intro}>
                    <AppText variant="title" accessibilityRole="header">
                        Nueva línea
                    </AppText>
                    <AppText variant="caption" tone="muted">
                        Después podrás agregarle sus recorridos de ida y regreso, con sus paraderos y horarios.
                    </AppText>
                </View>
                <LineForm
                    onSubmit={(values) => api.post("/admin/lines", values)}
                    onSaved={(line) => router.replace(`/admin/lineas/${line.id}`)}
                />
            </Screen>
        </RequireAuth>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 4
    }
})
