import { StyleSheet, View } from "react-native"
import { router } from "expo-router"
import { AppText } from "../../../components/AppText"
import { RequireAuth } from "../../../components/RequireAuth"
import { Screen } from "../../../components/Screen"
import { ScreenHeader } from "../../../components/ScreenHeader"
import { VehicleForm } from "../../../components/VehicleForm"
import { api } from "../../../api/client"

// Registro de un vehículo (ADM-02). Queda habilitado y operativo; su estado se cambia desde el detalle.
export default function NewVehicleScreen() {
    return (
        <RequireAuth adminOnly title="Registrar vehículo" fallback="/admin/vehiculos">
            <Screen>
                <ScreenHeader title="Registrar vehículo" fallback="/admin/vehiculos" />
                <View style={styles.intro}>
                    <AppText variant="title" accessibilityRole="header">
                        Nuevo vehículo
                    </AppText>
                    <AppText variant="caption" tone="muted">
                        Queda habilitado y operativo. Podrás cambiar su estado desde el detalle.
                    </AppText>
                </View>
                <VehicleForm
                    onSubmit={(values) => api.post("/admin/vehicles", values)}
                    onSaved={(vehicle) => router.replace(`/admin/vehiculos/${vehicle.id}`)}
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
