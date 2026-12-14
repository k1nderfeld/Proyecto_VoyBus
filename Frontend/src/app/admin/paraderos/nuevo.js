import { StyleSheet, View } from "react-native"
import { router } from "expo-router"
import { AppText } from "../../../components/AppText"
import { RequireAuth } from "../../../components/RequireAuth"
import { Screen } from "../../../components/Screen"
import { ScreenHeader } from "../../../components/ScreenHeader"
import { StopForm } from "../../../components/StopForm"
import { api } from "../../../api/client"

// Creación de un paradero (ADM-01). Queda activo y se puede agregar a los recorridos.
export default function NewStopScreen() {
    return (
        <RequireAuth adminOnly title="Crear paradero" fallback="/admin/paraderos">
            <Screen>
                <ScreenHeader title="Crear paradero" fallback="/admin/paraderos" />
                <View style={styles.intro}>
                    <AppText variant="title" accessibilityRole="header">
                        Nuevo paradero
                    </AppText>
                    <AppText variant="caption" tone="muted">
                        Queda activo. Después podrás agregarlo a los recorridos de las líneas.
                    </AppText>
                </View>
                <StopForm
                    onSubmit={(values) => api.post("/admin/stops", values)}
                    onSaved={(stop) => router.replace(`/admin/paraderos/${stop.id}`)}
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
