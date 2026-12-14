import { StyleSheet, View } from "react-native"
import { router, useLocalSearchParams } from "expo-router"
import { AppText } from "../../../components/AppText"
import { LineBadge } from "../../../components/LineBadge"
import { RequireAuth } from "../../../components/RequireAuth"
import { RouteForm } from "../../../components/RouteForm"
import { Screen } from "../../../components/Screen"
import { ScreenHeader } from "../../../components/ScreenHeader"
import { ErrorState, Loader } from "../../../components/States"
import { useApiData } from "../../../hooks/useApiData"
import { api } from "../../../api/client"
import { DIRECTION_OPTIONS } from "../../../lib/network"

// Creación de un recorrido de una línea (ADM-01), en el sentido que aún le falta (?lineaId=&sentido=).
// Después se le agregan los paraderos en orden y los horarios desde su detalle.
export default function NewRouteScreen() {
    return (
        <RequireAuth adminOnly title="Crear recorrido" fallback="/admin/lineas">
            <NewRouteContent />
        </RequireAuth>
    )
}

function NewRouteContent() {
    const params = useLocalSearchParams()
    const lineId = Array.isArray(params.lineaId) ? params.lineaId[0] : params.lineaId
    const requested = DIRECTION_OPTIONS.some((option) => option.value === params.sentido) ? params.sentido : null
    const fallback = lineId ? `/admin/lineas/${lineId}` : "/admin/lineas"

    const line = useApiData(
        ({ signal }) => api.get(`/admin/lines/${lineId}`, { signal }).then((response) => response.data),
        [lineId]
    )

    const taken = (line.data?.routes ?? []).map((route) => route.direction)
    const direction = requested ?? DIRECTION_OPTIONS.find((option) => !taken.includes(option.value))?.value ?? "outbound"

    return (
        <Screen>
            <ScreenHeader title="Crear recorrido" fallback={fallback} />
            {line.loading && !line.data && <Loader label="Cargando la línea" />}
            {line.error && <ErrorState message={line.error} onRetry={line.reload} />}
            {line.data && (
                <>
                    <View style={styles.intro}>
                        <View style={styles.row}>
                            <LineBadge code={line.data.code} color={line.data.color} size="sm" />
                            <AppText variant="caption" tone="muted" style={styles.flex}>
                                {line.data.name}
                            </AppText>
                        </View>
                        <AppText variant="title" accessibilityRole="header">
                            Nuevo recorrido
                        </AppText>
                        <AppText variant="caption" tone="muted">
                            Cada línea tiene un recorrido por sentido. Después agregarás sus paraderos y horarios.
                        </AppText>
                    </View>
                    <RouteForm
                        defaultDirection={direction}
                        takenDirections={taken}
                        onSubmit={(values) => api.post("/admin/routes", { lineId: line.data.id, ...values })}
                        onSaved={(route) => router.replace(`/admin/recorridos/${route.id}`)}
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
