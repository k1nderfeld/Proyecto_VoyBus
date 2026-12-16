import { StyleSheet, View } from "react-native"
import { useLocalSearchParams } from "expo-router"
import { SafeAreaView } from "react-native-safe-area-context"
import { AppText } from "../../../../components/AppText"
import { Card } from "../../../../components/Card"
import { PagedList } from "../../../../components/PagedList"
import { RequireAuth } from "../../../../components/RequireAuth"
import { ScreenHeader } from "../../../../components/ScreenHeader"
import { StatusChangeItem } from "../../../../components/StatusChangeItem"
import { useTheme } from "../../../../context/ThemeContext"
import { usePagedList } from "../../../../hooks/usePagedList"
import { api, queryString } from "../../../../api/client"

const PAGE_SIZE = 20

// Historial de estados de un vehículo (ADM-02), del más reciente al más antiguo. Cada cambio conserva su
// fecha, su responsable (administrador o conductor), su origen y su motivo.
export default function VehicleHistoryScreen() {
    return (
        <RequireAuth adminOnly title="Historial de estados" fallback="/admin/vehiculos">
            <VehicleHistoryContent />
        </RequireAuth>
    )
}

function VehicleHistoryContent() {
    const { vehicleId } = useLocalSearchParams()
    const { colors, spacing } = useTheme()

    const list = usePagedList(
        ({ page, signal }) =>
            api
                .get(`/admin/vehicles/${vehicleId}/status-history${queryString({ page, limit: PAGE_SIZE })}`, { signal })
                .then((response) => response.data),
        [vehicleId]
    )

    const vehicle = list.meta?.vehicle

    const header = (
        <View style={styles.header}>
            <ScreenHeader title="Historial de estados" fallback={`/admin/vehiculos/${vehicleId}`} />
            <View style={styles.intro}>
                <AppText variant="title" accessibilityRole="header">
                    {vehicle ? `Historial de ${vehicle.code}` : "Historial de estados"}
                </AppText>
                <AppText variant="caption" tone="muted">
                    Cada cambio conserva su fecha, responsable y motivo.
                </AppText>
            </View>
        </View>
    )

    return (
        <SafeAreaView edges={["top"]} style={[styles.fill, { backgroundColor: colors.background, paddingTop: spacing.xs }]}>
            <PagedList
                list={list}
                header={header}
                renderItem={({ item }) => (
                    <Card>
                        <StatusChangeItem change={item} />
                    </Card>
                )}
                loadingLabel="Cargando el historial"
                emptyIcon="time-outline"
                emptyTitle="Sin cambios registrados"
                emptyDescription="Los cambios de estado del vehículo aparecerán aquí."
            />
        </SafeAreaView>
    )
}

const styles = StyleSheet.create({
    fill: {
        flex: 1
    },
    header: {
        gap: 12,
        marginBottom: 16
    },
    intro: {
        gap: 4
    }
})
