import { StyleSheet, View } from "react-native"
import { router } from "expo-router"
import { AppText } from "../../../components/AppText"
import { DriverForm } from "../../../components/DriverForm"
import { RequireAuth } from "../../../components/RequireAuth"
import { Screen } from "../../../components/Screen"
import { ScreenHeader } from "../../../components/ScreenHeader"
import { api } from "../../../api/client"

// Registro de un conductor (ADM-02). La cuenta queda habilitada y puede iniciar sesión de inmediato.
export default function NewDriverScreen() {
    return (
        <RequireAuth adminOnly title="Registrar conductor" fallback="/admin/conductores">
            <Screen>
                <ScreenHeader title="Registrar conductor" fallback="/admin/conductores" />
                <View style={styles.intro}>
                    <AppText variant="title" accessibilityRole="header">
                        Nuevo conductor
                    </AppText>
                    <AppText variant="caption" tone="muted">
                        La cuenta queda habilitada y el conductor puede iniciar sesión con su correo o teléfono.
                    </AppText>
                </View>
                <DriverForm
                    onSubmit={(values) => api.post("/admin/drivers", values)}
                    onSaved={(driver) => router.replace(`/admin/conductores/${driver.id}`)}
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
