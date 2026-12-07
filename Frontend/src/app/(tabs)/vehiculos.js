import { useEffect, useState } from "react"
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native"
import { router, useLocalSearchParams } from "expo-router"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "../../components/AppText"
import { Badge } from "../../components/Badge"
import { Button } from "../../components/Button"
import { Card } from "../../components/Card"
import { LineBadge } from "../../components/LineBadge"
import { NetworkMap } from "../../components/NetworkMap"
import { Screen } from "../../components/Screen"
import { Notice } from "../../components/States"
import { useTheme } from "../../context/ThemeContext"
import { useApiData } from "../../hooks/useApiData"
import { api, queryString } from "../../api/client"
import { formatRelative, formatTime } from "../../lib/format"

const REFRESH_MS = 15000
const ALL_LINES = "all"

export default function VehiclesScreen() {
    const { colors } = useTheme()
    const params = useLocalSearchParams()
    const requestedLineId = Array.isArray(params.lineId) ? params.lineId[0] : params.lineId
    const requestedLine = requestedLineId ? String(requestedLineId) : ALL_LINES
    const [selection, setSelection] = useState({ requestedLine, value: requestedLine })
    const [selectedMarker, setSelectedMarker] = useState(null)
    const lineFilter = selection.requestedLine === requestedLine ? selection.value : requestedLine
    const selectedId = selectedMarker?.lineFilter === lineFilter ? selectedMarker.id : null

    const changeLine = (value) => setSelection({ requestedLine, value })

    const lines = useApiData(
        ({ signal }) => api.get("/lines?limit=50", { signal }).then((response) => response.data),
        []
    )

    const vehicles = useApiData(
        ({ signal }) =>
            api.get(`/vehicles${queryString({ lineId: lineFilter === ALL_LINES ? undefined : lineFilter })}`, { signal })
                .then((response) => response.data),
        [lineFilter]
    )

    const reload = vehicles.reload

    useEffect(() => {
        const timer = setInterval(reload, REFRESH_MS)
        return () => clearInterval(timer)
    }, [reload])

    const lineItems = lines.data?.items ?? []
    const items = vehicles.data?.items ?? []
    const total = vehicles.data?.total ?? 0
    const selected = items.find((item) => item.id === selectedId)
    const filteredLine = lineItems.find((line) => String(line.id) === lineFilter)

    return (
        <Screen refreshing={vehicles.loading} onRefresh={reload}>
            <View style={styles.header}>
                <AppText variant="title" accessibilityRole="header">
                    Vehículos
                </AppText>
                <AppText variant="caption" tone="muted">
                    {vehicles.loading && vehicles.data
                        ? "Actualizando posiciones…"
                        : vehicles.data
                            ? `Última actualización ${formatRelative(vehicles.data.updatedAt)}.`
                            : "Cargando posiciones…"}
                </AppText>
            </View>

            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filters}
                accessibilityLabel="Filtrar vehículos por línea"
            >
                <FilterChip
                    active={lineFilter === ALL_LINES}
                    label="Todas"
                    onPress={() => changeLine(ALL_LINES)}
                />
                {lineItems.map((line) => (
                    <FilterChip
                        key={line.id}
                        active={lineFilter === String(line.id)}
                        label={line.name}
                        line={line}
                        onPress={() => changeLine(String(line.id))}
                    />
                ))}
            </ScrollView>

            <View>
                <NetworkMap
                    style={styles.map}
                    fitToPoints
                    selectedId={selectedId}
                    onMarkerPress={(id) => setSelectedMarker({ lineFilter, id })}
                    markers={items.map((item) => ({
                        id: item.id,
                        latitude: item.lastLocation.latitude,
                        longitude: item.lastLocation.longitude,
                        title: `${item.vehicle.code} · Línea ${item.line.code}`,
                        description: `${item.route.name} (${item.route.directionLabel})`,
                        color: item.line.color
                    }))}
                />
                {vehicles.loading && vehicles.data && (
                    <View style={[styles.mapLoading, { backgroundColor: colors.surface }]}>
                        <ActivityIndicator color={colors.primary} />
                    </View>
                )}
            </View>

            {vehicles.error ? (
                <Notice tone="danger" title="No se pudieron cargar los vehículos">
                    {vehicles.error}
                </Notice>
            ) : selected ? (
                <VehicleDetail item={selected} />
            ) : (
                <Notice tone="info">
                    {!vehicles.data
                        ? "Cargando los vehículos con viaje activo…"
                        : total === 0
                            ? filteredLine
                                ? `No hay vehículos con viaje activo en la línea ${filteredLine.code} por ahora.`
                                : "No hay vehículos con viaje activo por ahora."
                            : `${total === 1 ? "1 vehículo" : `${total} vehículos`} con viaje activo` +
                                `${filteredLine ? ` en la línea ${filteredLine.code}` : ""}. Toca uno en el mapa para ver su detalle.`}
                </Notice>
            )}
        </Screen>
    )
}

function FilterChip({ active, label, line, onPress }) {
    const { colors, radius } = useTheme()

    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={line ? `Filtrar por línea ${line.code}, ${line.name}` : "Mostrar todas las líneas"}
            style={({ pressed }) => [
                styles.chip,
                {
                    backgroundColor: colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                    borderRadius: radius.pill,
                    opacity: pressed ? 0.8 : 1
                }
            ]}
        >
            {line ? (
                <LineBadge code={line.code} color={line.color} size="sm" />
            ) : (
                <Ionicons
                    name={active ? "checkmark-circle" : "apps-outline"}
                    size={18}
                    color={active ? colors.primary : colors.muted}
                />
            )}
            <AppText variant="caption" weight="semibold" tone={active ? "primary" : "soft"} numberOfLines={1} style={styles.chipText}>
                {label}
            </AppText>
        </Pressable>
    )
}

function VehicleDetail({ item }) {
    const { colors, radius } = useTheme()

    return (
        <Card>
            <View style={styles.vehicleHeader}>
                <View style={[styles.vehicleIcon, { backgroundColor: colors.primarySoft, borderRadius: radius.md }]}>
                    <Ionicons name="bus" size={22} color={colors.primary} />
                </View>
                <View style={styles.flex}>
                    <AppText variant="subtitle">{item.vehicle.code}</AppText>
                    <AppText variant="caption" tone="muted">
                        Patente {item.vehicle.plate}
                    </AppText>
                </View>
                <LineBadge code={item.line.code} color={item.line.color} />
            </View>

            <View style={styles.lineName}>
                <AppText variant="label">{item.line.name}</AppText>
                <Badge
                    label={item.line.statusLabel}
                    tone={item.line.status === "active" ? "success" : item.line.status === "suspended" ? "warning" : "neutral"}
                />
            </View>

            <View style={styles.facts}>
                <Fact icon="git-branch-outline" label="Recorrido" value={item.route.name} />
                <Fact icon="swap-horizontal-outline" label="Sentido" value={item.route.directionLabel} />
                <Fact
                    icon="location-outline"
                    label="Última ubicación"
                    value={`${Number(item.lastLocation.latitude).toFixed(4)}, ${Number(item.lastLocation.longitude).toFixed(4)}`}
                />
                <Fact
                    icon="time-outline"
                    label="Actualizado"
                    value={`${formatRelative(item.lastPositionAt)} · ${formatTime(item.lastPositionAt)}`}
                />
            </View>

            <Button
                title="Vincularme a este vehículo"
                icon="link-outline"
                onPress={() =>
                    router.push(`/vincular?codigo=${encodeURIComponent(item.vehicle.code)}&metodo=manual`)
                }
            />
        </Card>
    )
}

function Fact({ icon, label, value }) {
    const { colors } = useTheme()

    return (
        <View style={styles.fact}>
            <Ionicons name={icon} size={17} color={colors.muted} />
            <View style={styles.flex}>
                <AppText variant="caption" tone="muted">
                    {label}
                </AppText>
                <AppText variant="label">{value}</AppText>
            </View>
        </View>
    )
}

const styles = StyleSheet.create({
    header: {
        gap: 4
    },
    filters: {
        gap: 8,
        paddingRight: 8
    },
    chip: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        borderWidth: 1,
        paddingVertical: 6,
        paddingLeft: 8,
        paddingRight: 14,
        maxWidth: 240
    },
    chipText: {
        flexShrink: 1
    },
    map: {
        height: 300
    },
    mapLoading: {
        position: "absolute",
        top: 12,
        right: 12,
        padding: 8,
        borderRadius: 20
    },
    vehicleHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12
    },
    vehicleIcon: {
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center"
    },
    lineName: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10
    },
    facts: {
        gap: 10
    },
    fact: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10
    },
    flex: {
        flex: 1,
        gap: 2
    }
})
