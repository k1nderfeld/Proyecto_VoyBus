import { StyleSheet, View } from "react-native"
import { router, useLocalSearchParams } from "expo-router"
import { AppText } from "../../../../components/AppText"
import { LineBadge } from "../../../../components/LineBadge"
import { RequireAuth } from "../../../../components/RequireAuth"
import { RouteForm } from "../../../../components/RouteForm"
import { Screen } from "../../../../components/Screen"
import { ScreenHeader } from "../../../../components/ScreenHeader"
import { ErrorState, Loader } from "../../../../components/States"
import { useApiData } from "../../../../hooks/useApiData"
import { api } from "../../../../api/client"

// Edición de los datos de un recorrido (ADM-01): nombre, sentido y estado. Solo se envía lo que cambió.
export default function EditRouteScreen() {
    return (
        <RequireAuth adminOnly title="Editar recorrido" fallback="/admin/lineas">
            <EditRouteContent />
        </RequireAuth>
    )
}

function EditRouteContent() {
    const { routeId } = useLocalSearchParams()
    const route = useApiData(
        async ({ signal }) => {
            const detail = (await api.get(`/admin/routes/${routeId}`, { signal })).data
            const line = (await api.get(`/admin/lines/${detail.line.id}`, { signal })).data
            const taken = line.routes.filter((item) => item.id !== detail.id).map((item) => item.direction)
            return { ...detail, taken }
        },
        [routeId]
    )
    const fallback = `/admin/recorridos/${routeId}`
    const data = route.data

    return (
        <Screen>
            <ScreenHeader title="Editar recorrido" fallback={fallback} />
            {route.loading && !data && <Loader label="Cargando el recorrido" />}
            {route.error && <ErrorState message={route.error} onRetry={route.reload} />}
            {data && (
                <>
                    <View style={styles.intro}>
                        <View style={styles.row}>
                            <LineBadge code={data.line.code} color={data.line.color} size="sm" />
                            <AppText variant="caption" tone="muted" style={styles.flex}>
                                {data.line.name}
                            </AppText>
                        </View>
                        <AppText variant="title" accessibilityRole="header">
                            {data.name}
                        </AppText>
                    </View>
                    <RouteForm
                        route={data}
                        takenDirections={data.taken}
                        onSubmit={(changes) => api.patch(`/admin/routes/${routeId}`, changes)}
                        onSaved={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
                    />
                </>
            )}
        </Screen>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 6
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8
    },
    flex: {
        flex: 1
    }
})
