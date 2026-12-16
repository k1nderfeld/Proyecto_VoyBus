import { useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { router, useLocalSearchParams } from "expo-router"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "../../../../components/AppText"
import { Badge } from "../../../../components/Badge"
import { Button } from "../../../../components/Button"
import { Card } from "../../../../components/Card"
import { LineBadge } from "../../../../components/LineBadge"
import { NetworkMap } from "../../../../components/NetworkMap"
import { RequireAuth } from "../../../../components/RequireAuth"
import { Screen } from "../../../../components/Screen"
import { ScreenHeader } from "../../../../components/ScreenHeader"
import { SelectField } from "../../../../components/SelectField"
import { ErrorState, Loader, Notice } from "../../../../components/States"
import { useTheme } from "../../../../context/ThemeContext"
import { useToast } from "../../../../context/ToastContext"
import { useApiData } from "../../../../hooks/useApiData"
import { api } from "../../../../api/client"
import { countLabel } from "../../../../lib/admin"
import { MAX_ROUTE_STOPS, MIN_ROUTE_STOPS, tripsInProgressLabel } from "../../../../lib/network"

const STOPS_PAGE_SIZE = 50

// Todos los paraderos activos, página por página, para elegirlos en el recorrido.
const loadActiveStops = async (signal) => {
    const items = []

    for (let page = 1; ; page++) {
        const { data } = await api.get(`/admin/stops?status=active&limit=${STOPS_PAGE_SIZE}&page=${page}`, { signal })
        items.push(...data.items)
        if (page >= data.pagination.totalPages) return items
    }
}

// Paraderos de un recorrido (ADM-01): se eligen entre los paraderos activos y se ordenan; el primero es el
// inicio y el último el término. Se guardan todos juntos. No se pueden cambiar mientras el recorrido tenga
// viajes en curso, para no alterar esos viajes.
export default function RouteStopsScreen() {
    return (
        <RequireAuth adminOnly title="Paraderos del recorrido" fallback="/admin/lineas">
            <RouteStopsContent />
        </RequireAuth>
    )
}

function RouteStopsContent() {
    const { routeId } = useLocalSearchParams()
    const data = useApiData(
        async ({ signal }) => {
            const [route, stops] = await Promise.all([
                api.get(`/admin/routes/${routeId}`, { signal }).then((response) => response.data),
                loadActiveStops(signal)
            ])
            return { route, stops }
        },
        [routeId]
    )
    const fallback = `/admin/recorridos/${routeId}`

    return (
        <Screen>
            <ScreenHeader title="Paraderos del recorrido" fallback={fallback} />
            {data.loading && !data.data && <Loader label="Cargando los paraderos" />}
            {data.error && <ErrorState message={data.error} onRetry={data.reload} />}
            {data.data && <RouteStopsEditor route={data.data.route} activeStops={data.data.stops} fallback={fallback} />}
        </Screen>
    )
}

function RouteStopsEditor({ route, activeStops, fallback }) {
    const { colors } = useTheme()
    const toast = useToast()
    const [selected, setSelected] = useState(route.stops)
    const [error, setError] = useState(null)
    const [saving, setSaving] = useState(false)

    const originalKey = route.stops.map((stop) => stop.id).join(",")
    const changed = selected.map((stop) => stop.id).join(",") !== originalKey
    const inProgress = route.tripsInProgress > 0
    const lastIndex = selected.length - 1

    const options = activeStops
        .filter((stop) => !selected.some((item) => item.id === stop.id))
        .map((stop) => ({
            value: stop.id,
            label: stop.name,
            description: stop.code,
            searchText: `${stop.name} ${stop.code}`
        }))

    const add = (stopId) => {
        const stop = activeStops.find((item) => item.id === stopId)
        if (!stop) return

        setSelected((current) => [...current, stop])
        setError(null)
    }

    const move = (index, offset) => {
        setSelected((current) => {
            const next = [...current]
            const [item] = next.splice(index, 1)
            next.splice(index + offset, 0, item)
            return next
        })
    }

    const remove = (index) => setSelected((current) => current.filter((_, position) => position !== index))

    const save = async () => {
        if (selected.length < MIN_ROUTE_STOPS) {
            setError(`Agrega al menos ${MIN_ROUTE_STOPS} paraderos: el de inicio y el de término.`)
            return
        }

        setSaving(true)
        setError(null)

        try {
            const response = await api.put(`/admin/routes/${route.id}/stops`, { stopIds: selected.map((stop) => stop.id) })
            toast.success(response.message)
            if (router.canGoBack()) router.back()
            else router.replace(fallback)
        } catch (requestError) {
            setError(requestError.message)
            toast.error(requestError.message)
        } finally {
            setSaving(false)
        }
    }

    return (
        <>
            <View style={styles.intro}>
                <View style={styles.row}>
                    <LineBadge code={route.line.code} color={route.line.color} size="sm" />
                    <AppText variant="caption" tone="muted" style={styles.flex}>
                        {`${route.line.name} · ${route.directionLabel}`}
                    </AppText>
                </View>
                <AppText variant="title" accessibilityRole="header">
                    {route.name}
                </AppText>
                <AppText variant="caption" tone="muted">
                    Ordena los paraderos en el sentido del recorrido: el primero es el inicio y el último, el término.
                </AppText>
            </View>

            {inProgress && (
                <Notice tone="warning" title="Recorrido con viajes en curso">
                    {`Tiene ${tripsInProgressLabel(route.tripsInProgress)}. Para no alterarlos, podrás cambiar sus paraderos cuando terminen.`}
                </Notice>
            )}

            {selected.length > 1 && (
                <NetworkMap
                    style={styles.map}
                    fitToPoints
                    fitKey={selected.length}
                    path={selected}
                    pathColor={route.line.color}
                    markers={selected.map((stop, index) => ({
                        id: stop.id,
                        latitude: stop.latitude,
                        longitude: stop.longitude,
                        title: `${index + 1}. ${stop.name}`,
                        description: stop.code,
                        color: index === 0 || index === lastIndex ? route.line.color : colors.muted
                    }))}
                />
            )}

            <Card>
                <View style={styles.cardHeader}>
                    <AppText variant="subtitle">Paraderos en orden</AppText>
                    <AppText variant="caption" tone="muted">
                        {countLabel(selected.length, "paradero", "paraderos")}
                    </AppText>
                </View>

                {selected.map((stop, index) => (
                    <View key={stop.id} style={[styles.stopRow, { borderColor: colors.border }]}>
                        <View style={[styles.position, { backgroundColor: colors.surfaceAlt }]}>
                            <AppText variant="caption" weight="bold">
                                {index + 1}
                            </AppText>
                        </View>
                        <View style={styles.flex}>
                            <AppText variant="label">{stop.name}</AppText>
                            <View style={styles.badges}>
                                <AppText variant="caption" tone="muted">
                                    {stop.code}
                                </AppText>
                                {index === 0 && <Badge label="Inicio" tone="primary" />}
                                {index === lastIndex && index > 0 && <Badge label="Término" tone="primary" />}
                                {stop.status && stop.status !== "active" && <Badge label="Inactivo" tone="neutral" />}
                            </View>
                        </View>
                        <IconAction
                            icon="arrow-up"
                            label={`Subir ${stop.name}`}
                            disabled={inProgress || index === 0}
                            onPress={() => move(index, -1)}
                        />
                        <IconAction
                            icon="arrow-down"
                            label={`Bajar ${stop.name}`}
                            disabled={inProgress || index === lastIndex}
                            onPress={() => move(index, 1)}
                        />
                        <IconAction
                            icon="close"
                            label={`Quitar ${stop.name}`}
                            tone="danger"
                            disabled={inProgress}
                            onPress={() => remove(index)}
                        />
                    </View>
                ))}

                {selected.length === 0 && (
                    <AppText variant="caption" tone="muted">
                        Agrega el paradero de inicio y sigue en el orden en que pasa el bus.
                    </AppText>
                )}

                {!inProgress && selected.length < MAX_ROUTE_STOPS && (
                    <SelectField
                        label={selected.length ? "Agregar el siguiente paradero" : "Agregar el paradero de inicio"}
                        title="Agregar paradero"
                        icon="add-circle-outline"
                        placeholder="Elegir un paradero activo"
                        searchPlaceholder="Buscar por nombre o código"
                        emptyTitle="No hay más paraderos activos"
                        value={null}
                        options={options}
                        onChange={add}
                        hint="Se agrega al final; luego puedes moverlo con las flechas."
                    />
                )}
            </Card>

            {error && (
                <Notice tone="danger" title="No se pudieron guardar los paraderos">
                    {error}
                </Notice>
            )}

            <Button
                title="Guardar paraderos"
                icon="save-outline"
                onPress={save}
                loading={saving}
                disabled={inProgress || !changed}
            />
        </>
    )
}

function IconAction({ icon, label, onPress, disabled = false, tone = "muted" }) {
    const { colors, radius } = useTheme()

    return (
        <Pressable
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled }}
            hitSlop={4}
            style={({ pressed }) => [
                styles.iconAction,
                {
                    borderRadius: radius.sm,
                    backgroundColor: pressed ? colors.surfaceAlt : "transparent",
                    opacity: disabled ? 0.35 : 1
                }
            ]}
        >
            <Ionicons name={icon} size={20} color={colors[tone] ?? colors.muted} />
        </Pressable>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 6
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8
    },
    flex: {
        flex: 1,
        gap: 2
    },
    badges: {
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 6
    },
    map: {
        height: 240
    },
    cardHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between"
    },
    stopRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingBottom: 10,
        borderBottomWidth: StyleSheet.hairlineWidth
    },
    position: {
        width: 28,
        height: 28,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center"
    },
    iconAction: {
        width: 34,
        height: 34,
        alignItems: "center",
        justifyContent: "center"
    }
})
