import { useCallback, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"
import { router, useFocusEffect } from "expo-router"
import { SafeAreaView } from "react-native-safe-area-context"
import { AppText } from "../../components/AppText"
import { Button } from "../../components/Button"
import { Card } from "../../components/Card"
import { IncidentCard } from "../../components/IncidentCard"
import { IncidentReviewButton } from "../../components/IncidentReviewButton"
import { PagedList } from "../../components/PagedList"
import { RequireAuth } from "../../components/RequireAuth"
import { ScreenHeader } from "../../components/ScreenHeader"
import { Segmented } from "../../components/Segmented"
import { StatusChangeItem } from "../../components/StatusChangeItem"
import { useTheme } from "../../context/ThemeContext"
import { usePagedList } from "../../hooks/usePagedList"
import { api, queryString } from "../../api/client"

const PAGE_SIZE = 20

const sections = [
    { value: "incidents", label: "Incidencias" },
    { value: "observations", label: "Observaciones" }
]

const incidentFilters = [
    { value: "open", label: "Abiertas" },
    { value: "resolved", label: "Resueltas" },
    { value: "all", label: "Todas" }
]

// Lo que informan los conductores (ADM-02). Incidencias: problemas del vehículo o del recorrido, que el
// administrador marca como resueltas. Observaciones: notas sobre el vehículo al iniciar o terminar un
// turno. Desde cada una se abre el vehículo para cambiar su estado si corresponde.
export default function IncidentsAdminScreen() {
    return (
        <RequireAuth adminOnly title="Observaciones e incidencias" fallback="/panel">
            <IncidentsAdminContent />
        </RequireAuth>
    )
}

function IncidentsAdminContent() {
    const { colors, spacing } = useTheme()
    const [section, setSection] = useState("incidents")
    const [status, setStatus] = useState("open")

    const list = usePagedList(
        ({ page, signal }) => {
            const path =
                section === "incidents"
                    ? `/admin/incidents${queryString({ status: status === "all" ? undefined : status, page, limit: PAGE_SIZE })}`
                    : `/admin/observations${queryString({ page, limit: PAGE_SIZE })}`

            return api.get(path, { signal }).then((response) => response.data)
        },
        [section, status]
    )
    const { refresh } = list
    const firstFocus = useRef(true)

    // Al volver desde un vehículo, la lista se actualiza.
    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false
                return
            }
            refresh()
        }, [refresh])
    )

    const isIncidents = section === "incidents"

    const header = (
        <View style={styles.header}>
            <ScreenHeader title="Observaciones e incidencias" fallback="/panel" />
            <View style={styles.intro}>
                <AppText variant="title" accessibilityRole="header">
                    Lo que informan los conductores
                </AppText>
                <AppText variant="caption" tone="muted">
                    {isIncidents
                        ? "Problemas del vehículo o del recorrido. Márcalos como resueltos al revisarlos."
                        : "Notas sobre el vehículo al iniciar o terminar un turno."}
                </AppText>
            </View>
            <Segmented options={sections} value={section} onChange={setSection} accessibilityLabel="Qué revisar" />
            {isIncidents && (
                <Segmented options={incidentFilters} value={status} onChange={setStatus} accessibilityLabel="Estado de la incidencia" />
            )}
        </View>
    )

    const renderItem = ({ item }) =>
        isIncidents ? (
            <IncidentCard incident={item} showDriver>
                <View style={styles.actions}>
                    <IncidentReviewButton incident={item} onChanged={refresh} />
                    <VehicleLink vehicle={item.vehicle} />
                </View>
            </IncidentCard>
        ) : (
            <Card>
                <StatusChangeItem change={item} showVehicle />
                <VehicleLink vehicle={item.vehicle} />
            </Card>
        )

    return (
        <SafeAreaView edges={["top"]} style={[styles.fill, { backgroundColor: colors.background, paddingTop: spacing.xs }]}>
            <PagedList
                key={section}
                list={list}
                header={header}
                renderItem={renderItem}
                loadingLabel={isIncidents ? "Cargando incidencias" : "Cargando observaciones"}
                emptyIcon="checkmark-circle-outline"
                emptyTitle={
                    isIncidents
                        ? status === "open"
                            ? "No hay incidencias abiertas"
                            : "No hay incidencias"
                        : "No hay observaciones"
                }
                emptyDescription={
                    isIncidents
                        ? "Las incidencias que informen los conductores aparecerán aquí."
                        : "Las observaciones de los conductores sobre los vehículos aparecerán aquí."
                }
            />
        </SafeAreaView>
    )
}

function VehicleLink({ vehicle }) {
    return (
        <Button
            title={`Ver ${vehicle.code}`}
            icon="bus-outline"
            variant="ghost"
            size="sm"
            onPress={() => router.push(`/admin/vehiculos/${vehicle.id}`)}
            accessibilityLabel={`Ver el vehículo ${vehicle.code}`}
            style={styles.link}
        />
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
    },
    actions: {
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 8
    },
    link: {
        alignSelf: "flex-start"
    }
})
