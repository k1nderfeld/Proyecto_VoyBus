import { useCallback, useRef } from "react"
import { StyleSheet, View } from "react-native"
import { router, useFocusEffect } from "expo-router"
import { AppText } from "../../components/AppText"
import { Card } from "../../components/Card"
import { ListItem } from "../../components/ListItem"
import { NotificationBell } from "../../components/NotificationBell"
import { RequireAuth } from "../../components/RequireAuth"
import { Screen } from "../../components/Screen"
import { useNotifications } from "../../context/NotificationsContext"
import { useTheme } from "../../context/ThemeContext"
import { useApiData } from "../../hooks/useApiData"
import { api, queryString } from "../../api/client"
import { countLabel } from "../../lib/admin"
import { unreadLabel } from "../../lib/notifications"

// Panel del administrador: resumen de la flota y acceso a cada sección de gestión.
// ADM-02: conductores, vehículos, y observaciones e incidencias informadas por los conductores.
// ADM-03: turnos y asignaciones, y el margen de tolerancia para identificar atrasos.
// ADM-04: monitoreo de la operación en vivo.
// ADM-01: líneas, recorridos y paraderos de la red.
// NTF-03: avisos de las situaciones de la operación que requieren revisión.
export default function PanelTab() {
    return (
        <RequireAuth adminOnly title="Panel" fallback="/">
            <PanelContent />
        </RequireAuth>
    )
}

// Límites del día de hoy en la zona horaria del teléfono, para contar los turnos del día.
const todayRange = () => {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const end = new Date(start)
    end.setDate(end.getDate() + 1)
    return { from: start.toISOString(), to: new Date(end.getTime() - 1).toISOString() }
}

const totalOf = (path, params, signal) =>
    api.get(`${path}${queryString({ ...params, limit: 1 })}`, { signal }).then((response) => response.data.pagination.total)

function PanelContent() {
    const { unreadCount } = useNotifications()
    const summary = useApiData(
        async ({ signal }) => {
            const [drivers, vehicles, openIncidents, todayShifts, settings, monitoring, lines, stops] = await Promise.all([
                totalOf("/admin/drivers", {}, signal),
                totalOf("/admin/vehicles", {}, signal),
                totalOf("/admin/incidents", { status: "open" }, signal),
                totalOf("/admin/shifts", todayRange(), signal),
                api.get("/admin/settings/operation", { signal }).then((response) => response.data),
                api.get("/admin/monitoring/summary", { signal }).then((response) => response.data),
                totalOf("/admin/lines", { status: "active" }, signal),
                totalOf("/admin/stops", { status: "active" }, signal)
            ])

            return {
                drivers,
                vehicles,
                openIncidents,
                todayShifts,
                toleranceMinutes: settings.delayToleranceMinutes,
                inCirculation: monitoring.vehiclesInCirculation,
                overdueShifts: monitoring.shifts.overdue,
                lines,
                stops
            }
        },
        []
    )
    const reload = summary.reload
    const firstFocus = useRef(true)

    // Al volver desde una sección, el resumen se actualiza.
    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false
                return
            }
            reload()
        }, [reload])
    )

    const data = summary.data

    return (
        <Screen refreshing={summary.loading && Boolean(data)} onRefresh={reload}>
            <View style={styles.headerRow}>
                <View style={styles.header}>
                    <AppText variant="title" accessibilityRole="header">
                        Panel
                    </AppText>
                    <AppText variant="caption" tone="muted">
                        Administra la red, la flota, los turnos y lo que informan los conductores.
                    </AppText>
                </View>
                <NotificationBell />
            </View>

            <View style={styles.stats}>
                <Stat label="Conductores" value={data?.drivers} />
                <Stat label="Vehículos" value={data?.vehicles} />
                <Stat label="Incidencias abiertas" value={data?.openIncidents} tone={data?.openIncidents ? "warning" : "default"} />
            </View>
            {summary.error && !data && (
                <AppText variant="caption" tone="danger">
                    {summary.error}
                </AppText>
            )}

            <Card>
                <AppText variant="subtitle">Flota</AppText>
                <ListItem
                    icon="people-outline"
                    title="Conductores"
                    description="Registrar, editar, habilitar o deshabilitar cuentas de conductor"
                    onPress={() => router.push("/admin/conductores")}
                />
                <ListItem
                    icon="bus-outline"
                    title="Vehículos"
                    description="Registrar vehículos, cambiar su estado y revisar su historial"
                    onPress={() => router.push("/admin/vehiculos")}
                />
                <ListItem
                    icon="warning-outline"
                    title="Observaciones e incidencias"
                    description={
                        data?.openIncidents
                            ? `${countLabel(data.openIncidents, "incidencia abierta", "incidencias abiertas")} por revisar`
                            : "Lo que informan los conductores sobre vehículos y recorridos"
                    }
                    onPress={() => router.push("/admin/incidencias")}
                />
            </Card>

            <Card>
                <AppText variant="subtitle">Operación</AppText>
                <ListItem
                    icon={unreadCount ? "notifications" : "notifications-outline"}
                    title="Avisos"
                    description={
                        unreadCount
                            ? `${unreadLabel(unreadCount)}. Turnos sin iniciar, incidencias y vehículos`
                            : "Turnos sin iniciar, incidencias nuevas, vehículos fuera de servicio y viajes sin ubicación"
                    }
                    onPress={() => router.push("/avisos")}
                />
                <ListItem
                    icon="map-outline"
                    title="Monitoreo de la operación"
                    description={
                        data
                            ? `${countLabel(data.inCirculation, "vehículo", "vehículos")} en circulación` +
                                (data.overdueShifts ? `, ${countLabel(data.overdueShifts, "turno sin iniciar", "turnos sin iniciar")}` : "") +
                                ". Mapa y estado en vivo"
                            : "Mapa y estado en vivo de los vehículos en circulación"
                    }
                    onPress={() => router.push("/admin/monitoreo")}
                />
                <ListItem
                    icon="calendar-outline"
                    title="Turnos y asignaciones"
                    description={
                        data
                            ? `${countLabel(data.todayShifts, "turno", "turnos")} hoy. Crea y modifica los turnos de los conductores`
                            : "Crea y modifica los turnos de los conductores"
                    }
                    onPress={() => router.push("/admin/turnos")}
                />
                <ListItem
                    icon="timer-outline"
                    title="Margen de tolerancia"
                    description={
                        data
                            ? `${countLabel(data.toleranceMinutes, "minuto", "minutos")} para considerar un atraso`
                            : "Minutos de diferencia permitidos antes de considerar un atraso"
                    }
                    onPress={() => router.push("/admin/tolerancia")}
                />
            </Card>

            <Card>
                <AppText variant="subtitle">Red de transporte</AppText>
                <ListItem
                    icon="git-branch-outline"
                    title="Líneas y recorridos"
                    description={
                        data
                            ? `${countLabel(data.lines, "línea", "líneas")} en servicio. Recorridos, paraderos y horarios`
                            : "Líneas con sus recorridos, paraderos y horarios"
                    }
                    onPress={() => router.push("/admin/lineas")}
                />
                <ListItem
                    icon="location-outline"
                    title="Paraderos"
                    description={
                        data
                            ? `${countLabel(data.stops, "paradero activo", "paraderos activos")}. Código, nombre y ubicación`
                            : "Código, nombre y ubicación de cada paradero"
                    }
                    onPress={() => router.push("/admin/paraderos")}
                />
            </Card>
        </Screen>
    )
}

function Stat({ label, value, tone = "default" }) {
    const { colors, radius } = useTheme()

    return (
        <View
            accessible
            accessibilityLabel={`${label}: ${value ?? "cargando"}`}
            style={[styles.stat, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.md }]}
        >
            <AppText variant="title" tone={tone}>
                {value ?? "–"}
            </AppText>
            <AppText variant="caption" tone="muted">
                {label}
            </AppText>
        </View>
    )
}

const styles = StyleSheet.create({
    headerRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 12
    },
    header: {
        flex: 1,
        gap: 4
    },
    stats: {
        flexDirection: "row",
        gap: 8
    },
    stat: {
        flex: 1,
        gap: 2,
        padding: 12,
        borderWidth: 1
    }
})
