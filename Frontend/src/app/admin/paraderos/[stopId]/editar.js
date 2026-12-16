import { StyleSheet, View } from "react-native"
import { router, useLocalSearchParams } from "expo-router"
import { AppText } from "../../../../components/AppText"
import { RequireAuth } from "../../../../components/RequireAuth"
import { Screen } from "../../../../components/Screen"
import { ScreenHeader } from "../../../../components/ScreenHeader"
import { ErrorState, Loader } from "../../../../components/States"
import { StopForm } from "../../../../components/StopForm"
import { useApiData } from "../../../../hooks/useApiData"
import { api } from "../../../../api/client"

// Edición de un paradero (ADM-01). Solo se envían los campos que cambiaron.
export default function EditStopScreen() {
    return (
        <RequireAuth adminOnly title="Editar paradero" fallback="/admin/paraderos">
            <EditStopContent />
        </RequireAuth>
    )
}

function EditStopContent() {
    const { stopId } = useLocalSearchParams()
    const stop = useApiData(
        ({ signal }) => api.get(`/admin/stops/${stopId}`, { signal }).then((response) => response.data),
        [stopId]
    )
    const fallback = `/admin/paraderos/${stopId}`

    return (
        <Screen>
            <ScreenHeader title="Editar paradero" fallback={fallback} />
            {stop.loading && !stop.data && <Loader label="Cargando el paradero" />}
            {stop.error && <ErrorState message={stop.error} onRetry={stop.reload} />}
            {stop.data && (
                <>
                    <View style={styles.intro}>
                        <AppText variant="title" accessibilityRole="header">
                            {stop.data.name}
                        </AppText>
                        <AppText variant="caption" tone="muted">
                            Los cambios se ven de inmediato en los recorridos que pasan por este paradero.
                        </AppText>
                    </View>
                    <StopForm
                        stop={stop.data}
                        onSubmit={(changes) => api.patch(`/admin/stops/${stopId}`, changes)}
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
