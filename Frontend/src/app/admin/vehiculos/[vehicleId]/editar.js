import { StyleSheet, View } from "react-native"
import { router, useLocalSearchParams } from "expo-router"
import { AppText } from "../../../../components/AppText"
import { RequireAuth } from "../../../../components/RequireAuth"
import { Screen } from "../../../../components/Screen"
import { ScreenHeader } from "../../../../components/ScreenHeader"
import { ErrorState, Loader } from "../../../../components/States"
import { VehicleForm } from "../../../../components/VehicleForm"
import { useApiData } from "../../../../hooks/useApiData"
import { api } from "../../../../api/client"

// Edición de los datos de un vehículo (ADM-02). Solo se envían los campos que cambiaron.
export default function EditVehicleScreen() {
    return (
        <RequireAuth adminOnly title="Editar vehículo" fallback="/admin/vehiculos">
            <EditVehicleContent />
        </RequireAuth>
    )
}

function EditVehicleContent() {
    const { vehicleId } = useLocalSearchParams()
    const vehicle = useApiData(
        ({ signal }) => api.get(`/admin/vehicles/${vehicleId}`, { signal }).then((response) => response.data),
        [vehicleId]
    )
    const fallback = `/admin/vehiculos/${vehicleId}`

    return (
        <Screen>
            <ScreenHeader title="Editar vehículo" fallback={fallback} />
            {vehicle.loading && !vehicle.data && <Loader label="Cargando el vehículo" />}
            {vehicle.error && <ErrorState message={vehicle.error} onRetry={vehicle.reload} />}
            {vehicle.data && (
                <>
                    <View style={styles.intro}>
                        <AppText variant="title" accessibilityRole="header">
                            {vehicle.data.code}
                        </AppText>
                        <AppText variant="caption" tone="muted">
                            Cambia el identificador, la patente o la capacidad.
                        </AppText>
                    </View>
                    <VehicleForm
                        key={vehicle.data.updatedAt}
                        vehicle={vehicle.data}
                        onSubmit={(changes) => api.patch(`/admin/vehicles/${vehicleId}`, changes)}
                        onSaved={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
                    />
                </>
            )}
        </Screen>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 4
    }
})
