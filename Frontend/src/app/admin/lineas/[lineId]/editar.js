import { StyleSheet, View } from "react-native"
import { router, useLocalSearchParams } from "expo-router"
import { AppText } from "../../../../components/AppText"
import { LineForm } from "../../../../components/LineForm"
import { RequireAuth } from "../../../../components/RequireAuth"
import { Screen } from "../../../../components/Screen"
import { ScreenHeader } from "../../../../components/ScreenHeader"
import { ErrorState, Loader } from "../../../../components/States"
import { useApiData } from "../../../../hooks/useApiData"
import { api } from "../../../../api/client"

// Edición de una línea (ADM-01): código, nombre, color y estado del servicio. Solo se envía lo que cambió.
export default function EditLineScreen() {
    return (
        <RequireAuth adminOnly title="Editar línea" fallback="/admin/lineas">
            <EditLineContent />
        </RequireAuth>
    )
}

function EditLineContent() {
    const { lineId } = useLocalSearchParams()
    const line = useApiData(
        ({ signal }) => api.get(`/admin/lines/${lineId}`, { signal }).then((response) => response.data),
        [lineId]
    )
    const fallback = `/admin/lineas/${lineId}`

    return (
        <Screen>
            <ScreenHeader title="Editar línea" fallback={fallback} />
            {line.loading && !line.data && <Loader label="Cargando la línea" />}
            {line.error && <ErrorState message={line.error} onRetry={line.reload} />}
            {line.data && (
                <>
                    <View style={styles.intro}>
                        <AppText variant="title" accessibilityRole="header">
                            {`Línea ${line.data.code}`}
                        </AppText>
                        <AppText variant="caption" tone="muted">
                            Los cambios se ven de inmediato en la consulta de los pasajeros.
                        </AppText>
                    </View>
                    <LineForm
                        line={line.data}
                        onSubmit={(changes) => api.patch(`/admin/lines/${lineId}`, changes)}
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
