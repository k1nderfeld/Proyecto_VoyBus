import { useCallback, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"
import { router, useFocusEffect } from "expo-router"
import { SafeAreaView } from "react-native-safe-area-context"
import { AppText } from "../../../components/AppText"
import { Badge } from "../../../components/Badge"
import { Button } from "../../../components/Button"
import { Card } from "../../../components/Card"
import { PagedList } from "../../../components/PagedList"
import { RequireAuth } from "../../../components/RequireAuth"
import { ScreenHeader } from "../../../components/ScreenHeader"
import { SearchBar } from "../../../components/SearchBar"
import { Segmented } from "../../../components/Segmented"
import { useTheme } from "../../../context/ThemeContext"
import { useDebounced } from "../../../hooks/useApiData"
import { usePagedList } from "../../../hooks/usePagedList"
import { api, queryString } from "../../../api/client"
import { ENABLED_FILTERS, countLabel, driverStatusTone } from "../../../lib/admin"

const PAGE_SIZE = 20

const statusParam = { all: undefined, enabled: "active", disabled: "disabled" }

// Conductores registrados (ADM-02): búsqueda por nombre, identificador o contacto, y filtro por el estado
// de la cuenta. Desde aquí se registra un conductor nuevo o se abre su detalle.
export default function DriversScreen() {
    return (
        <RequireAuth adminOnly title="Conductores" fallback="/panel">
            <DriversContent />
        </RequireAuth>
    )
}

function DriversContent() {
    const { colors, spacing } = useTheme()
    const [search, setSearch] = useState("")
    const [filter, setFilter] = useState("all")
    const term = useDebounced(search.trim())

    const list = usePagedList(
        ({ page, signal }) =>
            api
                .get(
                    `/admin/drivers${queryString({ search: term, status: statusParam[filter], page, limit: PAGE_SIZE })}`,
                    { signal }
                )
                .then((response) => response.data),
        [term, filter]
    )
    const { refresh } = list
    const firstFocus = useRef(true)

    // Al volver desde el detalle o el registro, la lista se actualiza.
    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false
                return
            }
            refresh()
        }, [refresh])
    )

    const header = (
        <View style={styles.header}>
            <ScreenHeader title="Conductores" fallback="/panel" />
            <View style={styles.intro}>
                <AppText variant="title" accessibilityRole="header">
                    Conductores
                </AppText>
                <AppText variant="caption" tone="muted">
                    {list.loading ? "Cargando conductores" : countLabel(list.total, "conductor", "conductores")}
                </AppText>
            </View>

            <Button title="Registrar conductor" icon="person-add-outline" onPress={() => router.push("/admin/conductores/nuevo")} />

            <SearchBar
                value={search}
                onChangeText={setSearch}
                placeholder="Buscar por nombre, identificador o contacto"
            />
            <Segmented options={ENABLED_FILTERS} value={filter} onChange={setFilter} accessibilityLabel="Estado de la cuenta" />
        </View>
    )

    return (
        <SafeAreaView edges={["top"]} style={[styles.fill, { backgroundColor: colors.background, paddingTop: spacing.xs }]}>
            <PagedList
                list={list}
                header={header}
                renderItem={({ item }) => <DriverCard driver={item} />}
                loadingLabel="Cargando conductores"
                emptyIcon="people-outline"
                emptyTitle={term ? "Sin resultados" : "No hay conductores"}
                emptyDescription={
                    term ? `No encontramos conductores para "${term}".` : "Los conductores que registres aparecerán aquí."
                }
            />
        </SafeAreaView>
    )
}

function DriverCard({ driver }) {
    const contact = [driver.email, driver.phone].filter(Boolean).join(" · ")

    return (
        <Card
            onPress={() => router.push(`/admin/conductores/${driver.id}`)}
            accessibilityLabel={`${driver.name}, ${driver.driverCode}, ${driver.statusLabel}`}
        >
            <View style={styles.row}>
                <View style={styles.flex}>
                    <AppText variant="label">{driver.name}</AppText>
                    <AppText variant="caption" tone="muted">
                        {driver.driverCode}
                    </AppText>
                </View>
                <Badge label={driver.statusLabel} tone={driverStatusTone(driver.status)} />
            </View>
            {contact ? (
                <AppText variant="caption" tone="soft" numberOfLines={1}>
                    {contact}
                </AppText>
            ) : null}
            {driver.openIncidents > 0 && (
                <Badge
                    label={countLabel(driver.openIncidents, "incidencia abierta", "incidencias abiertas")}
                    tone="warning"
                />
            )}
        </Card>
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
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12
    },
    flex: {
        flex: 1,
        gap: 2
    }
})
