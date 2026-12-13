import { useCallback, useRef } from "react"
import { StyleSheet, View } from "react-native"
import { router, useFocusEffect } from "expo-router"
import { AppText } from "../../components/AppText"
import { Card } from "../../components/Card"
import { ListItem } from "../../components/ListItem"
import { RequireAuth } from "../../components/RequireAuth"
import { Screen } from "../../components/Screen"
import { useTheme } from "../../context/ThemeContext"
import { useApiData } from "../../hooks/useApiData"
import { api, queryString } from "../../api/client"
import { countLabel } from "../../lib/admin"

// Panel del administrador: resumen de la flota y acceso a cada sección de gestión.
// ADM-02: conductores, vehículos, y observaciones e incidencias informadas por los conductores.
export default function PanelTab() {
    return (
        <RequireAuth adminOnly title="Panel" fallback="/">
            <PanelContent />
        </RequireAuth>
    )
}

const totalOf = (path, params, signal) =>
    api.get(`${path}${queryString({ ...params, limit: 1 })}`, { signal }).then((response) => response.data.pagination.total)

function PanelContent() {
    const summary = useApiData(
        async ({ signal }) => {
            const [drivers, vehicles, openIncidents] = await Promise.all([
                totalOf("/admin/drivers", {}, signal),
                totalOf("/admin/vehicles", {}, signal),
                totalOf("/admin/incidents", { status: "open" }, signal)
            ])

            return { drivers, vehicles, openIncidents }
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
            <View style={styles.header}>
                <AppText variant="title" accessibilityRole="header">
                    Panel
                </AppText>
                <AppText variant="caption" tone="muted">
                    Administra la flota y revisa lo que informan los conductores.
                </AppText>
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
    header: {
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
