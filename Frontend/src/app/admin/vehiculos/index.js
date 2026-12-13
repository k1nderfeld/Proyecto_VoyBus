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
import { ENABLED_FILTERS, countLabel } from "../../../lib/admin"
import { vehicleStatusTone } from "../../../lib/driver"

const PAGE_SIZE = 20

const enabledParam = { all: undefined, enabled: "true", disabled: "false" }

// Vehículos de la flota (ADM-02): búsqueda por identificador o patente y filtro por habilitación. Cada
// vehículo muestra su estado operativo, si está en viaje y sus incidencias abiertas.
export default function VehiclesScreen() {
    return (
        <RequireAuth adminOnly title="Vehículos" fallback="/panel">
            <VehiclesContent />
        </RequireAuth>
    )
}

function VehiclesContent() {
    const { colors, spacing } = useTheme()
    const [search, setSearch] = useState("")
    const [filter, setFilter] = useState("all")
    const term = useDebounced(search.trim())

    const list = usePagedList(
        ({ page, signal }) =>
            api
                .get(
                    `/admin/vehicles${queryString({ search: term, enabled: enabledParam[filter], page, limit: PAGE_SIZE })}`,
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
            <ScreenHeader title="Vehículos" fallback="/panel" />
            <View style={styles.intro}>
                <AppText variant="title" accessibilityRole="header">
                    Vehículos
                </AppText>
                <AppText variant="caption" tone="muted">
                    {list.loading ? "Cargando vehículos" : countLabel(list.total, "vehículo", "vehículos")}
                </AppText>
            </View>

            <Button title="Registrar vehículo" icon="add" onPress={() => router.push("/admin/vehiculos/nuevo")} />

            <SearchBar value={search} onChangeText={setSearch} placeholder="Buscar por identificador o patente" />
            <Segmented options={ENABLED_FILTERS} value={filter} onChange={setFilter} accessibilityLabel="Habilitación" />
        </View>
    )

    return (
        <SafeAreaView edges={["top"]} style={[styles.fill, { backgroundColor: colors.background, paddingTop: spacing.xs }]}>
            <PagedList
                list={list}
                header={header}
                renderItem={({ item }) => <VehicleCard vehicle={item} />}
                loadingLabel="Cargando vehículos"
                emptyIcon="bus-outline"
                emptyTitle={term ? "Sin resultados" : "No hay vehículos"}
                emptyDescription={
                    term ? `No encontramos vehículos para "${term}".` : "Los vehículos que registres aparecerán aquí."
                }
            />
        </SafeAreaView>
    )
}

function VehicleCard({ vehicle }) {
    return (
        <Card
            onPress={() => router.push(`/admin/vehiculos/${vehicle.id}`)}
            accessibilityLabel={`${vehicle.code}, patente ${vehicle.plate}, ${vehicle.statusLabel}${vehicle.enabled ? "" : ", deshabilitado"}`}
        >
            <View style={styles.row}>
                <View style={styles.flex}>
                    <AppText variant="label">{vehicle.code}</AppText>
                    <AppText variant="caption" tone="muted">
                        {`Patente ${vehicle.plate} · ${vehicle.capacity} pasajeros`}
                    </AppText>
                </View>
                <Badge label={vehicle.statusLabel} tone={vehicleStatusTone(vehicle.status)} />
            </View>
            {(!vehicle.enabled || vehicle.inTrip || vehicle.openIncidents > 0) && (
                <View style={styles.badges}>
                    {!vehicle.enabled && <Badge label="Deshabilitado" tone="neutral" />}
                    {vehicle.inTrip && <Badge label="En viaje" tone="primary" />}
                    {vehicle.openIncidents > 0 && (
                        <Badge
                            label={countLabel(vehicle.openIncidents, "incidencia abierta", "incidencias abiertas")}
                            tone="warning"
                        />
                    )}
                </View>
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
    },
    badges: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6
    }
})
