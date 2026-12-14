import { useCallback, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"
import { router, useFocusEffect, useLocalSearchParams } from "expo-router"
import { AppText } from "../../../../components/AppText"
import { Badge } from "../../../../components/Badge"
import { Button } from "../../../../components/Button"
import { Card } from "../../../../components/Card"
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
import { daysLabel, networkStatusTone, scheduleRange, tripsInProgressLabel } from "../../../../lib/network"

// Detalle de un recorrido (ADM-01): paraderos en orden sobre el mapa, horarios de funcionamiento y estado.
// Desde aquí se editan sus datos, paraderos y horarios, y se activa o desactiva. Mientras tenga viajes en
// curso no se pueden cambiar sus paraderos ni su sentido, para no alterar esos viajes.
export default function RouteAdminDetailScreen() {
    return (
        <RequireAuth adminOnly title="Recorrido" fallback="/admin/lineas">
            <RouteAdminDetailContent />
        </RequireAuth>
    )
}

function RouteAdminDetailContent() {
    const { routeId } = useLocalSearchParams()
    const { colors } = useTheme()
    const toast = useToast()
    const [changing, setChanging] = useState(false)

    const route = useApiData(
        ({ signal }) =>
            api
                .get(`/admin/routes/${routeId}`, { signal })
                .then((response) => response.data)
                .catch((error) => {
                    if (error.status === 404) return { missing: true }
                    throw error
                }),
        [routeId]
    )
    const reload = route.reload
    const firstFocus = useRef(true)

    // Al volver desde la edición de datos, paraderos u horarios, el detalle se actualiza.
    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false
                return
            }
            reload()
        }, [reload])
    )

    const data = route.data
    const lineFallback = data?.line ? `/admin/lineas/${data.line.id}` : "/admin/lineas"
    const header = <ScreenHeader title="Recorrido" fallback={lineFallback} />

    if (route.loading && !data) {
        return (
            <Screen>
                {header}
                <Loader label="Cargando el recorrido" />
            </Screen>
        )
    }

    if (data?.missing) {
        return (
            <Screen>
                {header}
                <EmptyState
                    icon="git-branch-outline"
                    title="No encontramos ese recorrido"
                    description="Puede que el enlace no sea correcto."
                    actionLabel="Ver líneas"
                    onAction={() => router.replace("/admin/lineas")}
                />
            </Screen>
        )
    }

    if (route.error || !data) {
        return (
            <Screen>
                {header}
                <ErrorState message={route.error} onRetry={reload} />
            </Screen>
        )
    }

    const active = data.status === "active"
    const inProgress = data.tripsInProgress > 0
    const lastIndex = data.stops.length - 1

    const toggleStatus = async () => {
        if (active) {
            const confirmed = await confirmAction({
                title: "Desactivar recorrido",
                message:
                    `${data.name} dejará de mostrarse a los pasajeros y no se podrá usar en turnos nuevos.` +
                    (inProgress ? ` Sus ${tripsInProgressLabel(data.tripsInProgress)} terminarán normalmente.` : "") +
                    " Podrás activarlo de nuevo cuando quieras.",
                confirmLabel: "Desactivar",
                destructive: true
            })
            if (!confirmed) return
        }

        setChanging(true)

        try {
            const response = active
                ? await api.delete(`/admin/routes/${data.id}`)
                : await api.patch(`/admin/routes/${data.id}`, { status: "active" })
            toast.success(active ? response.message : "Recorrido activado correctamente.")
            reload()
        } catch (requestError) {
            toast.error(requestError.message)
        } finally {
            setChanging(false)
        }
    }

    return (
        <Screen refreshing={route.loading} onRefresh={reload}>
            {header}

            <View style={styles.intro}>
                <View style={styles.row}>
                    <LineBadge code={data.line.code} color={data.line.color} size="sm" />
                    <AppText variant="caption" tone="muted" style={styles.flex}>
                        {data.line.name}
                    </AppText>
                </View>
                <AppText variant="overline" tone="muted">
                    {data.directionLabel}
                </AppText>
                <AppText variant="title" accessibilityRole="header">
                    {data.name}
                </AppText>
                <View style={styles.badges}>
                    <Badge label={data.statusLabel} tone={networkStatusTone(data.status)} />
                    {inProgress && <Badge label={tripsInProgressLabel(data.tripsInProgress)} tone="primary" />}
                </View>
            </View>

            {inProgress && (
                <Notice tone="info" title="Recorrido con viajes en curso">
                    {`Tiene ${tripsInProgressLabel(data.tripsInProgress)}. Para no alterarlos, sus paraderos y su sentido se podrán cambiar cuando terminen. El nombre, los horarios y el estado sí se pueden cambiar.`}
                </Notice>
            )}
            {!active && (
                <Notice tone="warning" title="Recorrido inactivo">
                    No se muestra a los pasajeros y no se puede usar en turnos nuevos.
                </Notice>
            )}
            {data.stops.length < 2 && (
                <Notice tone="warning" title="Faltan paraderos">
                    Agrega al menos el paradero de inicio y el de término para definir el trazado que ven los pasajeros y siguen los conductores.
                </Notice>
            )}

            <View style={styles.actions}>
                <Button
                    title="Editar datos"
                    icon="create-outline"
                    variant="secondary"
                    size="sm"
                    onPress={() => router.push(`/admin/recorridos/${data.id}/editar`)}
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

            {data.stops.length > 0 && (
                <NetworkMap
                    style={styles.map}
                    fitToPoints
                    path={data.stops}
                    pathColor={data.line.color}
                    markers={data.stops.map((stop, index) => ({
                        id: stop.id,
                        latitude: stop.latitude,
                        longitude: stop.longitude,
                        title: `${stop.position}. ${stop.name}`,
                        description: stop.code,
                        color: index === 0 || index === lastIndex ? data.line.color : colors.muted
                    }))}
                />
            )}

            <Card>
                <View style={styles.cardHeader}>
                    <AppText variant="subtitle">Paraderos</AppText>
                    <AppText variant="caption" tone="muted">
                        {countLabel(data.stops.length, "paradero", "paraderos")}
                    </AppText>
                </View>
                {data.stops.map((stop, index) => (
                    <View key={stop.id} style={styles.stopRow}>
                        <View style={[styles.position, { backgroundColor: colors.surfaceAlt }]}>
                            <AppText variant="caption" weight="bold">
                                {stop.position}
                            </AppText>
                        </View>
                        <View style={styles.flex}>
                            <AppText variant="label">{stop.name}</AppText>
                            <AppText variant="caption" tone="muted">
                                {stop.code}
                            </AppText>
                        </View>
                        {index === 0 && <Badge label="Inicio" tone="primary" />}
                        {index === lastIndex && index > 0 && <Badge label="Término" tone="primary" />}
                        {stop.status !== "active" && <Badge label="Inactivo" tone="neutral" />}
                    </View>
                ))}
                {data.stops.length === 0 && (
                    <AppText variant="caption" tone="muted">
                        El recorrido aún no tiene paraderos.
                    </AppText>
                )}
                <Button
                    title={data.stops.length ? "Editar paraderos" : "Agregar paraderos"}
                    icon="list-outline"
                    variant="secondary"
                    size="sm"
                    disabled={inProgress}
                    onPress={() => router.push(`/admin/recorridos/${data.id}/paraderos`)}
                />
            </Card>

            <Card>
                <AppText variant="subtitle">Horarios de funcionamiento</AppText>
                {data.schedules.map((schedule, index) => (
                    <View key={`${schedule.daysLabel}-${index}`} style={styles.scheduleRow}>
                        <AppText variant="label" style={styles.flex}>
                            {schedule.daysLabel ?? daysLabel(schedule.days)}
                        </AppText>
                        <AppText variant="label" tone="soft">
                            {scheduleRange(schedule)}
                        </AppText>
                    </View>
                ))}
                {data.schedules.length === 0 && (
                    <AppText variant="caption" tone="muted">
                        Sin horarios. Los pasajeros no verán cuándo funciona el recorrido.
                    </AppText>
                )}
                <Button
                    title={data.schedules.length ? "Editar horarios" : "Agregar horarios"}
                    icon="time-outline"
                    variant="secondary"
                    size="sm"
                    onPress={() => router.push(`/admin/recorridos/${data.id}/horarios`)}
                />
            </Card>
        </Screen>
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
        gap: 6
    },
    actions: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8
    },
    map: {
        height: 260
    },
    cardHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between"
    },
    stopRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10
    },
    position: {
        width: 28,
        height: 28,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center"
    },
    scheduleRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10
    }
})
