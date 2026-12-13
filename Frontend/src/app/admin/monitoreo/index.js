import { useState } from "react"
import { StyleSheet, View } from "react-native"
import { router } from "expo-router"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "../../../components/AppText"
import { Badge } from "../../../components/Badge"
import { Button } from "../../../components/Button"
import { Card } from "../../../components/Card"
import { LineBadge } from "../../../components/LineBadge"
import { ListItem } from "../../../components/ListItem"
import { NetworkMap } from "../../../components/NetworkMap"
import { RequireAuth } from "../../../components/RequireAuth"
import { Screen } from "../../../components/Screen"
import { ScreenHeader } from "../../../components/ScreenHeader"
import { Segmented } from "../../../components/Segmented"
import { ErrorState, Loader, Notice } from "../../../components/States"
import { useTheme } from "../../../context/ThemeContext"
import { useApiData } from "../../../hooks/useApiData"
import { usePolledData } from "../../../hooks/usePolledData"
import { api, queryString } from "../../../api/client"
import { countLabel } from "../../../lib/admin"
import { formatRelative, formatTime } from "../../../lib/format"
import { MONITORING_REFRESH_MS, locationStatus, vehicleMarker } from "../../../lib/monitoring"

const ALL = "all"

const locationFilters = [
    { value: ALL, label: "Todos" },
    { value: "stale", label: "Ubicación atrasada" }
]

// Monitoreo de la operación (ADM-04): resumen del día, vehículos en circulación sobre el mapa y su estado.
// Se actualiza solo cada pocos segundos. Un vehículo deja de mostrarse en cuanto su viaje termina; si su
// ubicación se atrasa, se marca con otro color y se conserva la hora de la última actualización.
export default function MonitoringScreen() {
    return (
        <RequireAuth adminOnly title="Monitoreo de la operación" fallback="/panel">
            <MonitoringContent />
        </RequireAuth>
    )
}

function MonitoringContent() {
    const { colors } = useTheme()
    const [line, setLine] = useState(ALL)
    const [location, setLocation] = useState(ALL)
    const [selectedId, setSelectedId] = useState(null)

    const summary = usePolledData(
        ({ signal }) => api.get("/admin/monitoring/summary", { signal }).then((response) => response.data),
        MONITORING_REFRESH_MS
    )
    const vehicles = usePolledData(
        ({ signal }) =>
            api
                .get(
                    `/admin/monitoring/vehicles${queryString({
                        lineId: line === ALL ? undefined : line,
                        stale: location === "stale" ? "true" : undefined
                    })}`,
                    { signal }
                )
                .then((response) => response.data),
        MONITORING_REFRESH_MS,
        [line, location]
    )
    const lines = useApiData(
        ({ signal }) => api.get("/lines?limit=50", { signal }).then((response) => response.data.items),
        []
    )

    const items = vehicles.data?.items ?? []
    const located = items.filter((item) => item.location)
    const selected = items.find((item) => item.vehicle.id === selectedId)
    const lineOptions = [{ value: ALL, label: "Todas" }, ...(lines.data ?? []).map((item) => ({ value: String(item.id), label: item.code }))]

    const refresh = () => {
        summary.reload()
        vehicles.reload()
    }

    return (
        <Screen refreshing={false} onRefresh={refresh}>
            <ScreenHeader title="Monitoreo" fallback="/panel" />
            <View style={styles.intro}>
                <AppText variant="title" accessibilityRole="header">
                    Operación en vivo
                </AppText>
                <AppText variant="caption" tone="muted">
                    {vehicles.receivedAt
                        ? `Actualizado a las ${formatTime(vehicles.receivedAt)}. Se actualiza solo cada ${MONITORING_REFRESH_MS / 1000} segundos.`
                        : "Cargando la operación…"}
                </AppText>
            </View>

            <SummaryTiles summary={summary.data} />
            <OverdueShifts summary={summary.data} />

            {vehicles.error && (
                <Notice tone="danger" title="No se pudo actualizar">
                    {vehicles.data
                        ? `Se muestra la información de las ${formatTime(vehicles.receivedAt)}. ${vehicles.error}`
                        : vehicles.error}
                </Notice>
            )}

            <Segmented options={lineOptions} value={line} onChange={setLine} accessibilityLabel="Filtrar por línea" />
            <Segmented options={locationFilters} value={location} onChange={setLocation} accessibilityLabel="Filtrar por ubicación" />

            <NetworkMap
                style={styles.map}
                fitToPoints
                fitKey={`${line}-${location}-${located.length}`}
                selectedId={selectedId}
                onMarkerPress={setSelectedId}
                markers={located.map((item) => vehicleMarker(item, { colors }))}
            />
            <MapLegend />

            {selected && <SelectedVehicle item={selected} onClose={() => setSelectedId(null)} />}

            <View style={styles.listHeader}>
                <AppText variant="subtitle">En circulación</AppText>
                {vehicles.data && (
                    <AppText variant="caption" tone="muted">
                        {countLabel(vehicles.data.total, "vehículo", "vehículos")}
                    </AppText>
                )}
            </View>

            {vehicles.loading && !vehicles.data ? (
                <Loader label="Cargando los vehículos en circulación" />
            ) : !vehicles.data && vehicles.error ? (
                <ErrorState message={vehicles.error} onRetry={vehicles.reload} />
            ) : items.length === 0 ? (
                <Notice tone="info">
                    {location === "stale"
                        ? "Ningún vehículo en circulación tiene la ubicación atrasada."
                        : "No hay vehículos en circulación con este filtro por ahora."}
                </Notice>
            ) : (
                items.map((item) => <VehicleRow key={item.tripId} item={item} />)
            )}
        </Screen>
    )
}

function SummaryTiles({ summary }) {
    const tiles = [
        { label: "En circulación", value: summary?.vehiclesInCirculation },
        { label: "Ubicación atrasada", value: summary?.staleLocations, warn: summary?.staleLocations > 0 },
        { label: "Turnos en curso", value: summary?.shifts.inProgress },
        { label: "Turnos sin iniciar", value: summary?.shifts.overdue, warn: summary?.shifts.overdue > 0 },
        { label: "Incidencias abiertas", value: summary?.openIncidents, warn: summary?.openIncidents > 0 },
        { label: "Paradas solicitadas", value: summary?.pendingStopRequests }
    ]

    return (
        <View style={styles.tiles}>
            {tiles.map((tile) => (
                <Tile key={tile.label} {...tile} />
            ))}
        </View>
    )
}

function Tile({ label, value, warn }) {
    const { colors, radius } = useTheme()

    return (
        <View
            accessible
            accessibilityLabel={`${label}: ${value ?? "cargando"}`}
            style={[styles.tile, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.md }]}
        >
            <AppText variant="title" tone={warn ? "warning" : "default"}>
                {value ?? "–"}
            </AppText>
            <AppText variant="caption" tone="muted">
                {label}
            </AppText>
        </View>
    )
}

// Turnos que debieron comenzar (pasada la tolerancia) y siguen sin iniciarse; cada uno abre su detalle.
function OverdueShifts({ summary }) {
    if (!summary?.overdueShifts.length) return null

    return (
        <Card>
            <View style={styles.listHeader}>
                <AppText variant="subtitle">Turnos sin iniciar</AppText>
                <Badge label={countLabel(summary.shifts.overdue, "turno", "turnos")} tone="warning" />
            </View>
            <AppText variant="caption" tone="muted">
                {`Debieron comenzar hace más de ${summary.toleranceMinutes} min y el conductor aún no los inicia.`}
            </AppText>
            {summary.overdueShifts.map((shift) => (
                <ListItem
                    key={shift.id}
                    icon="alarm-outline"
                    title={`${shift.driver?.name ?? "Sin conductor"} · ${shift.vehicle.code}`}
                    description={`Desde las ${formatTime(shift.plannedStartAt)} · ${shift.minutesLate} min de atraso`}
                    onPress={() => router.push(`/admin/turnos/${shift.id}`)}
                />
            ))}
        </Card>
    )
}

function MapLegend() {
    const { colors } = useTheme()

    return (
        <View style={styles.legend}>
            <View style={styles.legendItem}>
                <View style={[styles.dot, { backgroundColor: colors.primary }]} />
                <AppText variant="caption" tone="muted">
                    Color de la línea: ubicación al día
                </AppText>
            </View>
            <View style={styles.legendItem}>
                <View style={[styles.dot, { backgroundColor: colors.warning }]} />
                <AppText variant="caption" tone="muted">
                    Ubicación atrasada
                </AppText>
            </View>
        </View>
    )
}

function SelectedVehicle({ item, onClose }) {
    const status = locationStatus(item.location)

    return (
        <Card>
            <View style={styles.row}>
                <LineBadge code={item.line.code} color={item.line.color} />
                <View style={styles.flex}>
                    <AppText variant="subtitle">{item.vehicle.code}</AppText>
                    <AppText variant="caption" tone="muted">
                        {`${item.route.name} · ${item.route.directionLabel}`}
                    </AppText>
                </View>
                <Badge label={status.badge} tone={status.tone} />
            </View>
            <AppText variant="caption" tone="soft">
                {status.text}
            </AppText>
            <View style={styles.actions}>
                <Button title="Ver detalle" icon="open-outline" size="sm" onPress={() => router.push(`/admin/monitoreo/${item.vehicle.id}`)} />
                <Button title="Cerrar" variant="ghost" size="sm" onPress={onClose} />
            </View>
        </Card>
    )
}

function VehicleRow({ item }) {
    const { colors } = useTheme()
    const status = locationStatus(item.location)
    const next = item.progress?.nextStop

    return (
        <Card
            onPress={() => router.push(`/admin/monitoreo/${item.vehicle.id}`)}
            accessibilityLabel={`${item.vehicle.code}, línea ${item.line.code} ${item.route.directionLabel}, ${status.badge}`}
        >
            <View style={styles.row}>
                <LineBadge code={item.line.code} color={item.line.color} />
                <View style={styles.flex}>
                    <AppText variant="label">{`${item.vehicle.code} · ${item.route.directionLabel}`}</AppText>
                    <AppText variant="caption" tone="muted" numberOfLines={1}>
                        {item.driver ? `${item.driver.name}${item.driver.driverCode ? ` · ${item.driver.driverCode}` : ""}` : "Sin conductor"}
                    </AppText>
                </View>
                <Badge label={status.badge} tone={status.tone} />
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </View>

            <View style={styles.meta}>
                <Ionicons name="time-outline" size={15} color={colors.muted} />
                <AppText variant="caption" tone="soft" style={styles.flex}>
                    {item.location ? status.text : `${status.text} Viaje iniciado ${formatRelative(item.startedAt)}.`}
                </AppText>
            </View>
            {next && (
                <View style={styles.meta}>
                    <Ionicons name="flag-outline" size={15} color={colors.muted} />
                    <AppText variant="caption" tone="soft" style={styles.flex}>
                        {`Próximo paradero: ${next.name} · ${item.progress.passedStops} de ${item.progress.totalStops} superados`}
                    </AppText>
                </View>
            )}

            {(item.pendingRequestsCount > 0 || item.openIncidents > 0 || item.vehicle.status !== "operational") && (
                <View style={styles.badges}>
                    {item.pendingRequestsCount > 0 && (
                        <Badge label={countLabel(item.pendingRequestsCount, "parada solicitada", "paradas solicitadas")} tone="primary" />
                    )}
                    {item.openIncidents > 0 && (
                        <Badge label={countLabel(item.openIncidents, "incidencia abierta", "incidencias abiertas")} tone="warning" />
                    )}
                    {item.vehicle.status !== "operational" && <Badge label={item.vehicle.statusLabel} tone="warning" />}
                </View>
            )}
        </Card>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 4
    },
    tiles: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8
    },
    tile: {
        flexBasis: "31%",
        flexGrow: 1,
        gap: 2,
        padding: 12,
        borderWidth: 1
    },
    map: {
        height: 320
    },
    legend: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 16
    },
    legendItem: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6
    },
    dot: {
        width: 10,
        height: 10,
        borderRadius: 5
    },
    listHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between"
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10
    },
    flex: {
        flex: 1,
        gap: 2
    },
    meta: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6
    },
    badges: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6
    },
    actions: {
        flexDirection: "row",
        gap: 8
    }
})
