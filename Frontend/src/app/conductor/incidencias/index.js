import { useCallback, useRef } from "react"
import { StyleSheet, View } from "react-native"
import { router, useFocusEffect } from "expo-router"
import { SafeAreaView } from "react-native-safe-area-context"
import { AppText } from "../../../components/AppText"
import { Button } from "../../../components/Button"
import { IncidentCard } from "../../../components/IncidentCard"
import { PagedList } from "../../../components/PagedList"
import { RequireAuth } from "../../../components/RequireAuth"
import { ScreenHeader } from "../../../components/ScreenHeader"
import { useTheme } from "../../../context/ThemeContext"
import { useApiData } from "../../../hooks/useApiData"
import { usePagedList } from "../../../hooks/usePagedList"
import { api, queryString } from "../../../api/client"

const PAGE_SIZE = 10

// Incidencias informadas por el conductor (VEH-03), de la más reciente a la más antigua. Quedan
// abiertas hasta que el administrador las revise. Solo se pueden informar durante un turno en curso.
export default function IncidentsScreen() {
    return (
        <RequireAuth driverOnly title="Incidencias" fallback="/turno">
            <IncidentsContent />
        </RequireAuth>
    )
}

function IncidentsContent() {
    const { colors, spacing } = useTheme()

    const list = usePagedList(
        ({ page, signal }) =>
            api
                .get(`/driver/incidents${queryString({ page, limit: PAGE_SIZE })}`, { signal })
                .then((response) => response.data),
        []
    )

    // Para ofrecer el botón de informar solo se necesita saber si el turno vigente está en curso.
    const assignment = useApiData(
        ({ signal }) => api.get("/driver/assignment", { signal }).then((response) => response.data),
        []
    )
    const shiftInProgress = assignment.data?.status === "in_progress"

    const { refresh } = list
    const reloadAssignment = assignment.reload
    const firstFocus = useRef(true)

    // Al volver desde una incidencia nueva, se actualiza la lista.
    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false
                return
            }
            refresh()
            reloadAssignment()
        }, [refresh, reloadAssignment])
    )

    const header = (
        <View style={styles.header}>
            <ScreenHeader title="Incidencias" fallback="/turno" />
            <AppText variant="title" accessibilityRole="header">
                Incidencias
            </AppText>
            <AppText variant="caption" tone="muted">
                Problemas del vehículo o del recorrido que informaste. El administrador las revisa y las marca como resueltas.
            </AppText>

            {shiftInProgress ? (
                <Button
                    title="Informar incidencia"
                    icon="add"
                    onPress={() => router.push("/conductor/incidencias/nueva")}
                />
            ) : (
                !assignment.loading && (
                    <AppText variant="caption" tone="muted">
                        Podrás informar incidencias durante un turno en curso.
                    </AppText>
                )
            )}
        </View>
    )

    return (
        <SafeAreaView edges={["top"]} style={[styles.fill, { backgroundColor: colors.background, paddingTop: spacing.xs }]}>
            <PagedList
                list={list}
                header={header}
                renderItem={({ item }) => <IncidentCard incident={item} />}
                loadingLabel="Cargando tus incidencias"
                emptyIcon="checkmark-circle-outline"
                emptyTitle="No has informado incidencias"
                emptyDescription="Si durante un turno el vehículo o el recorrido presentan un problema, infórmalo desde aquí o desde la pestaña Turno."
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
