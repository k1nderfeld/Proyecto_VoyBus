import { StyleSheet, View } from "react-native"
import { router, useLocalSearchParams } from "expo-router"
import { AppText } from "../../../../components/AppText"
import { DriverForm } from "../../../../components/DriverForm"
import { RequireAuth } from "../../../../components/RequireAuth"
import { Screen } from "../../../../components/Screen"
import { ScreenHeader } from "../../../../components/ScreenHeader"
import { ErrorState, Loader } from "../../../../components/States"
import { useApiData } from "../../../../hooks/useApiData"
import { api } from "../../../../api/client"

// Edición de los datos de un conductor (ADM-02). Solo se envían los campos que cambiaron.
export default function EditDriverScreen() {
    return (
        <RequireAuth adminOnly title="Editar conductor" fallback="/admin/conductores">
            <EditDriverContent />
        </RequireAuth>
    )
}

function EditDriverContent() {
    const { driverId } = useLocalSearchParams()
    const driver = useApiData(
        ({ signal }) => api.get(`/admin/drivers/${driverId}`, { signal }).then((response) => response.data),
        [driverId]
    )
    const fallback = `/admin/conductores/${driverId}`

    return (
        <Screen>
            <ScreenHeader title="Editar conductor" fallback={fallback} />
            {driver.loading && !driver.data && <Loader label="Cargando el conductor" />}
            {driver.error && <ErrorState message={driver.error} onRetry={driver.reload} />}
            {driver.data && (
                <>
                    <View style={styles.intro}>
                        <AppText variant="title" accessibilityRole="header">
                            {driver.data.name}
                        </AppText>
                        <AppText variant="caption" tone="muted">
                            Cambia los datos y el contacto del conductor.
                        </AppText>
                    </View>
                    <DriverForm
                        key={driver.data.updatedAt}
                        driver={driver.data}
                        onSubmit={(changes) => api.patch(`/admin/drivers/${driverId}`, changes)}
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
