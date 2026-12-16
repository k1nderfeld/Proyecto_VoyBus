import { useState } from "react"
import { StyleSheet, View } from "react-native"
import { useLocalSearchParams } from "expo-router"
import { SafeAreaView } from "react-native-safe-area-context"
import { AppText } from "../../../components/AppText"
import { PagedList } from "../../../components/PagedList"
import { RequireAuth } from "../../../components/RequireAuth"
import { ScreenHeader } from "../../../components/ScreenHeader"
import { Segmented } from "../../../components/Segmented"
import { ShiftSummaryCard } from "../../../components/ShiftSummaryCard"
import { useTheme } from "../../../context/ThemeContext"
import { usePagedList } from "../../../hooks/usePagedList"
import { api, queryString } from "../../../api/client"

const PAGE_SIZE = 10

const scopes = [
    { value: "upcoming", label: "Próximos" },
    { value: "past", label: "Anteriores" }
]

// Turnos del conductor (VEH-03): los próximos (incluido el que está en curso) y los anteriores, con
// el resumen de su cumplimiento. Se puede abrir directamente en los anteriores con ?scope=past.
export default function ShiftsScreen() {
    return (
        <RequireAuth driverOnly title="Mis turnos" fallback="/turno">
            <ShiftsContent />
        </RequireAuth>
    )
}

function ShiftsContent() {
    const { colors, spacing } = useTheme()
    const params = useLocalSearchParams()
    const [scope, setScope] = useState(params.scope === "past" ? "past" : "upcoming")

    const list = usePagedList(
        ({ page, signal }) =>
            api
                .get(`/driver/shifts${queryString({ scope, page, limit: PAGE_SIZE })}`, { signal })
                .then((response) => response.data),
        [scope]
    )

    const upcoming = scope === "upcoming"
    const tolerance = list.meta?.toleranceMinutes

    const header = (
        <View style={styles.header}>
            <ScreenHeader title="Mis turnos" fallback="/turno" />
            <AppText variant="title" accessibilityRole="header">
                Mis turnos
            </AppText>

            <Segmented options={scopes} value={scope} onChange={setScope} accessibilityLabel="Turnos" />

            {tolerance != null && (
                <AppText variant="caption" tone="muted">
                    {`El cumplimiento considera un margen de tolerancia de ${tolerance} min respecto de lo planificado.`}
                </AppText>
            )}
        </View>
    )

    return (
        <SafeAreaView edges={["top"]} style={[styles.fill, { backgroundColor: colors.background, paddingTop: spacing.xs }]}>
            <PagedList
                list={list}
                header={header}
                renderItem={({ item }) => <ShiftSummaryCard shift={item} />}
                loadingLabel="Cargando tus turnos"
                emptyIcon="calendar-outline"
                emptyTitle={upcoming ? "No tienes turnos próximos" : "Todavía no tienes turnos anteriores"}
                emptyDescription={
                    upcoming
                        ? "Cuando el administrador te asigne un turno, aparecerá aquí."
                        : "Los turnos terminados aparecerán aquí con su cumplimiento."
                }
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
    }
})
