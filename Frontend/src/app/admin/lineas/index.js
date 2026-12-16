import { useCallback, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"
import { router, useFocusEffect } from "expo-router"
import { SafeAreaView } from "react-native-safe-area-context"
import { AppText } from "../../../components/AppText"
import { Badge } from "../../../components/Badge"
import { Button } from "../../../components/Button"
import { Card } from "../../../components/Card"
import { LineBadge } from "../../../components/LineBadge"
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
import { LINE_FILTERS, networkStatusTone } from "../../../lib/network"

const PAGE_SIZE = 20

// Líneas de la red (ADM-01): búsqueda por código o nombre y filtro por estado del servicio. Cada línea
// muestra sus recorridos; desde el detalle se editan la línea, sus recorridos, paraderos y horarios.
export default function LinesAdminScreen() {
    return (
        <RequireAuth adminOnly title="Líneas y recorridos" fallback="/panel">
            <LinesAdminContent />
        </RequireAuth>
    )
}

function LinesAdminContent() {
    const { colors, spacing } = useTheme()
    const [search, setSearch] = useState("")
    const [filter, setFilter] = useState("all")
    const term = useDebounced(search.trim())

    const list = usePagedList(
        ({ page, signal }) =>
            api
                .get(
                    `/admin/lines${queryString({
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
            <ScreenHeader title="Líneas y recorridos" fallback="/panel" />
            <View style={styles.intro}>
                <AppText variant="title" accessibilityRole="header">
                    Líneas
                </AppText>
                <AppText variant="caption" tone="muted">
                    {list.loading ? "Cargando líneas" : countLabel(list.total, "línea", "líneas")}
                </AppText>
            </View>

            <Button title="Crear línea" icon="add" onPress={() => router.push("/admin/lineas/nueva")} />

            <SearchBar value={search} onChangeText={setSearch} placeholder="Buscar por código o nombre" />
            <Segmented options={LINE_FILTERS} value={filter} onChange={setFilter} accessibilityLabel="Estado del servicio" />
        </View>
    )

    return (
        <SafeAreaView edges={["top"]} style={[styles.fill, { backgroundColor: colors.background, paddingTop: spacing.xs }]}>
            <PagedList
                list={list}
                header={header}
                renderItem={({ item }) => <LineAdminCard line={item} />}
                loadingLabel="Cargando líneas"
                emptyIcon="git-branch-outline"
                emptyTitle={term ? "Sin resultados" : "No hay líneas"}
                emptyDescription={term ? `No encontramos líneas para "${term}".` : "Las líneas que crees aparecerán aquí."}
            />
        </SafeAreaView>
    )
}

function LineAdminCard({ line }) {
    const inactiveRoutes = line.routes.filter((route) => route.status !== "active").length

    return (
        <Card
            onPress={() => router.push(`/admin/lineas/${line.id}`)}
            accessibilityLabel={`Línea ${line.code}, ${line.name}, ${line.statusLabel}, ${countLabel(line.routeCount, "recorrido", "recorridos")}`}
        >
            <View style={styles.row}>
                <LineBadge code={line.code} color={line.color} />
                <View style={styles.flex}>
                    <AppText variant="label">{line.name}</AppText>
                    <AppText variant="caption" tone="muted">
                        {line.routes.length
                            ? line.routes.map((route) => route.directionLabel).join(" y ")
                            : "Sin recorridos"}
                    </AppText>
                </View>
            </View>
            <View style={styles.badges}>
                <Badge label={line.statusLabel} tone={networkStatusTone(line.status)} />
                {inactiveRoutes > 0 && (
                    <Badge label={countLabel(inactiveRoutes, "recorrido inactivo", "recorridos inactivos")} tone="neutral" />
                )}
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
    },
    badges: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6
    }
})
