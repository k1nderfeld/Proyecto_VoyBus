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
import { countLabel } from "../../../lib/admin"
import { ACTIVE_FILTERS, formatCoordinates, networkStatusTone } from "../../../lib/network"

const PAGE_SIZE = 20

// Paraderos de la red (ADM-01): búsqueda por código o nombre y filtro por estado. Un paradero inactivo deja
// de mostrarse a los pasajeros y no se puede agregar a recorridos.
export default function StopsAdminScreen() {
    return (
        <RequireAuth adminOnly title="Paraderos" fallback="/panel">
            <StopsAdminContent />
        </RequireAuth>
    )
}

function StopsAdminContent() {
    const { colors, spacing } = useTheme()
    const [search, setSearch] = useState("")
    const [filter, setFilter] = useState("all")
    const term = useDebounced(search.trim())

    const list = usePagedList(
        ({ page, signal }) =>
            api
                .get(
                    `/admin/stops${queryString({
                        search: term,
                        status: filter === "all" ? undefined : filter,
                        page,
                        limit: PAGE_SIZE
                    })}`,
                    { signal }
                )
                .then((response) => response.data),
        [term, filter]
    )
    const { refresh } = list
    const firstFocus = useRef(true)

    // Al volver desde el detalle o la creación, la lista se actualiza.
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
            <ScreenHeader title="Paraderos" fallback="/panel" />
            <View style={styles.intro}>
                <AppText variant="title" accessibilityRole="header">
                    Paraderos
                </AppText>
                <AppText variant="caption" tone="muted">
                    {list.loading ? "Cargando paraderos" : countLabel(list.total, "paradero", "paraderos")}
                </AppText>
            </View>

            <Button title="Crear paradero" icon="add" onPress={() => router.push("/admin/paraderos/nuevo")} />

            <SearchBar value={search} onChangeText={setSearch} placeholder="Buscar por código o nombre" />
            <Segmented options={ACTIVE_FILTERS} value={filter} onChange={setFilter} accessibilityLabel="Estado" />
        </View>
    )

    return (
        <SafeAreaView edges={["top"]} style={[styles.fill, { backgroundColor: colors.background, paddingTop: spacing.xs }]}>
            <PagedList
                list={list}
                header={header}
                renderItem={({ item }) => <StopAdminCard stop={item} />}
                loadingLabel="Cargando paraderos"
                emptyIcon="location-outline"
                emptyTitle={term ? "Sin resultados" : "No hay paraderos"}
                emptyDescription={
                    term ? `No encontramos paraderos para "${term}".` : "Los paraderos que crees aparecerán aquí."
                }
            />
        </SafeAreaView>
    )
}

function StopAdminCard({ stop }) {
    return (
        <Card
            onPress={() => router.push(`/admin/paraderos/${stop.id}`)}
            accessibilityLabel={`${stop.name}, código ${stop.code}, ${stop.statusLabel}`}
        >
            <View style={styles.row}>
                <View style={styles.flex}>
                    <AppText variant="label">{stop.name}</AppText>
                    <AppText variant="caption" tone="muted">
                        {`${stop.code} · ${formatCoordinates(stop.latitude, stop.longitude)}`}
                    </AppText>
                </View>
                <Badge label={stop.statusLabel} tone={networkStatusTone(stop.status)} />
            </View>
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
