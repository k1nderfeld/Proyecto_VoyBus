import { useCallback, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"
import { router, useFocusEffect, useLocalSearchParams } from "expo-router"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "../../../../components/AppText"
import { Badge } from "../../../../components/Badge"
import { Button } from "../../../../components/Button"
import { Card } from "../../../../components/Card"
import { LineBadge } from "../../../../components/LineBadge"
import { RequireAuth } from "../../../../components/RequireAuth"
import { Screen } from "../../../../components/Screen"
import { ScreenHeader } from "../../../../components/ScreenHeader"
import { EmptyState, ErrorState, Loader, Notice } from "../../../../components/States"
import { useTheme } from "../../../../context/ThemeContext"
import { useToast } from "../../../../context/ToastContext"
import { useApiData } from "../../../../hooks/useApiData"
import { api } from "../../../../api/client"
import { countLabel } from "../../../../lib/admin"
import { confirmAction } from "../../../../lib/confirm"
import {
    DIRECTION_OPTIONS,
    LINE_STATUS_HINTS,
    daysLabel,
    networkStatusTone,
    scheduleRange,
    tripsInProgressLabel
} from "../../../../lib/network"

// Detalle de una línea (ADM-01): estado del servicio y sus recorridos de ida y regreso, con sus paraderos,
// horarios y viajes en curso. Desde aquí se edita la línea, se agregan recorridos y se activa o desactiva.
export default function LineAdminDetailScreen() {
    return (
        <RequireAuth adminOnly title="Línea" fallback="/admin/lineas">
            <LineAdminDetailContent />
        </RequireAuth>
    )
}

function LineAdminDetailContent() {
    const { lineId } = useLocalSearchParams()
    const toast = useToast()
    const [changing, setChanging] = useState(false)

    const line = useApiData(
        ({ signal }) =>
            api
                .get(`/admin/lines/${lineId}`, { signal })
                .then((response) => response.data)
                .catch((error) => {
                    if (error.status === 404) return { missing: true }
                    throw error
                }),
        [lineId]
    )
    const reload = line.reload
    const firstFocus = useRef(true)

    // Al volver desde la edición o un recorrido, el detalle se actualiza.
    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false
                return
            }
            reload()
        }, [reload])
    )

    const data = line.data
    const header = <ScreenHeader title="Línea" fallback="/admin/lineas" />

    if (line.loading && !data) {
        return (
            <Screen>
                {header}
                <Loader label="Cargando la línea" />
            </Screen>
        )
    }

    if (data?.missing) {
        return (
            <Screen>
                {header}
                <EmptyState
                    icon="git-branch-outline"
                    title="No encontramos esa línea"
                    description="Puede que el enlace no sea correcto."
                    actionLabel="Ver líneas"
                    onAction={() => router.replace("/admin/lineas")}
                />
            </Screen>
        )
    }

    if (line.error || !data) {
        return (
            <Screen>
                {header}
                <ErrorState message={line.error} onRetry={reload} />
            </Screen>
        )
    }

    const inactive = data.status === "inactive"
    const missingDirections = DIRECTION_OPTIONS.filter(
        (direction) => !data.routes.some((route) => route.direction === direction.value)
    )

    const toggleStatus = async () => {
        if (!inactive) {
            const confirmed = await confirmAction({
                title: "Dejar fuera de servicio",
                message: `La línea ${data.code} dejará de mostrarse a los pasajeros y no se podrá usar en turnos nuevos. Podrás activarla de nuevo cuando quieras.`,
                confirmLabel: "Dejar fuera de servicio",
                destructive: true
            })
            if (!confirmed) return
        }

        setChanging(true)

        try {
            const response = inactive
                ? await api.patch(`/admin/lines/${data.id}`, { status: "active" })
                : await api.delete(`/admin/lines/${data.id}`)
            toast.success(inactive ? "Línea en servicio nuevamente." : response.message)
            reload()
        } catch (requestError) {
            toast.error(requestError.message)
        } finally {
            setChanging(false)
        }
    }

    return (
        <Screen refreshing={line.loading} onRefresh={reload}>
            {header}

            <View style={styles.titleRow}>
                <LineBadge code={data.code} color={data.color} />
                <View style={styles.flex}>
                    <AppText variant="title" accessibilityRole="header">
                        {data.name}
                    </AppText>
                </View>
            </View>
            <View style={styles.badges}>
                <Badge label={data.statusLabel} tone={networkStatusTone(data.status)} />
                <Badge label={countLabel(data.routeCount, "recorrido", "recorridos")} tone="neutral" />
            </View>

            {data.status !== "active" && (
                <Notice tone={inactive ? "warning" : "info"} title={data.statusLabel}>
                    {LINE_STATUS_HINTS[data.status]}
                </Notice>
            )}

            <View style={styles.actions}>
                <Button
                    title="Editar línea"
                    icon="create-outline"
                    variant="secondary"
                    size="sm"
                    onPress={() => router.push(`/admin/lineas/${data.id}/editar`)}
                />
                <Button
                    title={inactive ? "Poner en servicio" : "Dejar fuera de servicio"}
                    icon={inactive ? "checkmark-circle-outline" : "close-circle-outline"}
                    variant={inactive ? "secondary" : "ghost"}
                    size="sm"
                    loading={changing}
                    onPress={toggleStatus}
                />
            </View>

            <AppText variant="subtitle">Recorridos</AppText>
            {data.routes.map((route) => (
                <RouteSummaryCard key={route.id} route={route} />
            ))}
            {data.routes.length === 0 && (
                <Notice tone="info">
                    La línea aún no tiene recorridos. Agrega el de ida y el de regreso para que los pasajeros puedan consultarla.
                </Notice>
            )}
            {missingDirections.map((direction) => (
                <Button
                    key={direction.value}
                    title={`Agregar recorrido de ${direction.label.toLowerCase()}`}
                    icon="add"
                    variant="secondary"
                    onPress={() => router.push(`/admin/recorridos/nuevo?lineaId=${data.id}&sentido=${direction.value}`)}
                />
            ))}
        </Screen>
    )
}

function RouteSummaryCard({ route }) {
    const { colors } = useTheme()
    const first = route.stops[0]
    const last = route.stops[route.stops.length - 1]

    return (
        <Card
            onPress={() => router.push(`/admin/recorridos/${route.id}`)}
            accessibilityLabel={`${route.directionLabel}, ${route.name}, ${route.statusLabel}, ${countLabel(route.stops.length, "paradero", "paraderos")}`}
        >
            <View style={styles.row}>
                <View style={styles.flex}>
                    <AppText variant="overline" tone="muted">
                        {route.directionLabel}
                    </AppText>
                    <AppText variant="label">{route.name}</AppText>
                </View>
                <Badge label={route.statusLabel} tone={networkStatusTone(route.status)} />
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </View>

            <View style={styles.meta}>
                <Ionicons name="location-outline" size={15} color={colors.muted} />
                <AppText variant="caption" tone="soft" style={styles.flex}>
                    {route.stops.length
                        ? `${countLabel(route.stops.length, "paradero", "paraderos")}: ${first.name} → ${last.name}`
                        : "Sin paraderos"}
                </AppText>
            </View>
            <View style={styles.meta}>
                <Ionicons name="time-outline" size={15} color={colors.muted} />
                <AppText variant="caption" tone="soft" style={styles.flex}>
                    {route.schedules.length
                        ? route.schedules.map((schedule) => `${daysLabel(schedule.days)} ${scheduleRange(schedule)}`).join(" · ")
                        : "Sin horarios"}
                </AppText>
            </View>
            {route.tripsInProgress > 0 && (
                <View style={styles.badges}>
                    <Badge label={tripsInProgressLabel(route.tripsInProgress)} tone="primary" />
                </View>
            )}
        </Card>
    )
}

const styles = StyleSheet.create({
    titleRow: {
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
    },
    actions: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10
    },
    meta: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6
    }
})
