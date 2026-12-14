import { useCallback, useRef, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { router, useFocusEffect, useLocalSearchParams } from "expo-router"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "../../../../components/AppText"
import { Badge } from "../../../../components/Badge"
import { Button } from "../../../../components/Button"
import { Card } from "../../../../components/Card"
import { Fact } from "../../../../components/Fact"
import { LineBadge } from "../../../../components/LineBadge"
import { NetworkMap } from "../../../../components/NetworkMap"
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
import { formatCoordinates, networkStatusTone } from "../../../../lib/network"

// Detalle de un paradero (ADM-01): ubicación, recorridos que pasan por él, edición y activación.
// Un paradero inactivo deja de mostrarse a los pasajeros y en los recorridos, y no se puede agregar a otros.
export default function StopAdminDetailScreen() {
    return (
        <RequireAuth adminOnly title="Paradero" fallback="/admin/paraderos">
            <StopAdminDetailContent />
        </RequireAuth>
    )
}

function StopAdminDetailContent() {
    const { stopId } = useLocalSearchParams()
    const { colors } = useTheme()
    const toast = useToast()
    const [changing, setChanging] = useState(false)

    const stop = useApiData(
        ({ signal }) =>
            api
                .get(`/admin/stops/${stopId}`, { signal })
                .then((response) => response.data)
                .catch((error) => {
                    if (error.status === 404) return { missing: true }
                    throw error
                }),
        [stopId]
    )
    const reload = stop.reload
    const firstFocus = useRef(true)

    // Al volver desde la edición, el detalle se actualiza.
    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false
                return
            }
            reload()
        }, [reload])
    )

    const data = stop.data
    const header = <ScreenHeader title="Paradero" fallback="/admin/paraderos" />

    if (stop.loading && !data) {
        return (
            <Screen>
                {header}
                <Loader label="Cargando el paradero" />
            </Screen>
        )
    }

    if (data?.missing) {
        return (
            <Screen>
                {header}
                <EmptyState
                    icon="location-outline"
                    title="No encontramos ese paradero"
                    description="Puede que el enlace no sea correcto."
                    actionLabel="Ver paraderos"
                    onAction={() => router.replace("/admin/paraderos")}
                />
            </Screen>
        )
    }

    if (stop.error || !data) {
        return (
            <Screen>
                {header}
                <ErrorState message={stop.error} onRetry={reload} />
            </Screen>
        )
    }

    const active = data.status === "active"
    const activeRoutes = data.lines.filter((item) => item.route.status === "active" && item.line.status !== "inactive")

    const toggleStatus = async () => {
        if (active) {
            const confirmed = await confirmAction({
                title: "Desactivar paradero",
                message:
                    `${data.name} dejará de mostrarse a los pasajeros y no se podrá agregar a recorridos.` +
                    (activeRoutes.length
                        ? ` También dejará de aparecer en ${countLabel(activeRoutes.length, "recorrido activo", "recorridos activos")}.`
                        : "") +
                    " Podrás activarlo de nuevo cuando quieras.",
                confirmLabel: "Desactivar",
                destructive: true
            })
            if (!confirmed) return
        }

        setChanging(true)

        try {
            const response = active
                ? await api.delete(`/admin/stops/${data.id}`)
                : await api.patch(`/admin/stops/${data.id}`, { status: "active" })
            toast.success(active ? response.message : "Paradero activado correctamente.")
            reload()
        } catch (requestError) {
            toast.error(requestError.message)
        } finally {
            setChanging(false)
        }
    }

    return (
        <Screen refreshing={stop.loading} onRefresh={reload}>
            {header}

            <View style={styles.intro}>
                <AppText variant="overline" tone="muted">
                    {data.code}
                </AppText>
                <View style={styles.titleRow}>
                    <AppText variant="title" accessibilityRole="header" style={styles.flex}>
                        {data.name}
                    </AppText>
                    <Badge label={data.statusLabel} tone={networkStatusTone(data.status)} />
                </View>
            </View>

            {!active && (
                <Notice tone="warning" title="Paradero inactivo">
                    No se muestra a los pasajeros ni en los recorridos, y no se puede agregar a otros recorridos.
                </Notice>
            )}

            <NetworkMap
                style={styles.map}
                fitToPoints
                markers={[{ id: data.id, latitude: data.latitude, longitude: data.longitude, title: data.name, color: colors.primary }]}
                initialRegion={{ latitude: data.latitude, longitude: data.longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
            />

            <Card>
                <Fact icon="pricetag-outline" label="Código" value={data.code} />
                <Fact icon="navigate-outline" label="Coordenadas" value={formatCoordinates(data.latitude, data.longitude)} />
                <View style={styles.actions}>
                    <Button
                        title="Editar paradero"
                        icon="create-outline"
                        variant="secondary"
                        size="sm"
                        onPress={() => router.push(`/admin/paraderos/${data.id}/editar`)}
                    />
                    <Button
                        title={active ? "Desactivar" : "Activar"}
                        icon={active ? "close-circle-outline" : "checkmark-circle-outline"}
                        variant={active ? "ghost" : "secondary"}
                        size="sm"
                        loading={changing}
                        onPress={toggleStatus}
                    />
                </View>
            </Card>

            <Card>
                <View style={styles.cardHeader}>
                    <AppText variant="subtitle">Recorridos</AppText>
                    <AppText variant="caption" tone="muted">
                        {countLabel(data.lines.length, "recorrido", "recorridos")}
                    </AppText>
                </View>
                {data.lines.length ? (
                    data.lines.map((item) => <RouteUsage key={item.route.id} item={item} />)
                ) : (
                    <AppText variant="caption" tone="muted">
                        Ningún recorrido pasa por este paradero. Agrégalo desde el recorrido de una línea.
                    </AppText>
                )}
            </Card>
        </Screen>
    )
}

function RouteUsage({ item }) {
    const { colors, radius } = useTheme()
    const { line, route } = item

    return (
        <Pressable
            onPress={() => router.push(`/admin/recorridos/${route.id}`)}
            accessibilityRole="button"
            accessibilityLabel={`Línea ${line.code}, ${route.directionLabel}, ${route.name}, paradero ${route.position} del recorrido`}
            style={({ pressed }) => [
                styles.usage,
                { backgroundColor: colors.surfaceAlt, borderRadius: radius.md, opacity: pressed ? 0.8 : 1 }
            ]}
        >
            <LineBadge code={line.code} color={line.color} size="sm" />
            <View style={styles.flex}>
                <AppText variant="label">{`${route.directionLabel} · ${route.name}`}</AppText>
                <AppText variant="caption" tone="muted">
                    {`Paradero ${route.position} del recorrido`}
                </AppText>
            </View>
            {(route.status !== "active" || line.status === "inactive") && <Badge label="Inactivo" tone="neutral" />}
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 4
    },
    titleRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10
    },
    flex: {
        flex: 1,
        gap: 2
    },
    map: {
        height: 220
    },
    actions: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8
    },
    cardHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between"
    },
    usage: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        padding: 10
    }
})
