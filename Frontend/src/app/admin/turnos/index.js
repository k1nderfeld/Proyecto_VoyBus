import { useCallback, useRef, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { router, useFocusEffect, useLocalSearchParams } from "expo-router"
import { SafeAreaView } from "react-native-safe-area-context"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "../../../components/AppText"
import { Badge } from "../../../components/Badge"
import { Button } from "../../../components/Button"
import { Card } from "../../../components/Card"
import { PagedList } from "../../../components/PagedList"
import { RequireAuth } from "../../../components/RequireAuth"
import { ScreenHeader } from "../../../components/ScreenHeader"
import { Segmented } from "../../../components/Segmented"
import { useTheme } from "../../../context/ThemeContext"
import { usePagedList } from "../../../hooks/usePagedList"
import { api, queryString } from "../../../api/client"
import { countLabel } from "../../../lib/admin"
import { complianceTone, formatTimeRange, shiftStatusTone } from "../../../lib/driver"
import { formatLongDate, todayISO } from "../../../lib/format"
import { DATE_PATTERN, addDaysToDate, combineDateTime, shiftStatusFilters } from "../../../lib/shifts"

const PAGE_SIZE = 20

const dayLabel = (date) => {
    const today = todayISO()
    if (date === today) return "Hoy"
    if (date === addDaysToDate(today, 1)) return "Mañana"
    if (date === addDaysToDate(today, -1)) return "Ayer"
    return null
}

// Turnos de un día (ADM-03), en orden de inicio, con su conductor, vehículo, viajes y cumplimiento.
// Se puede cambiar de día y filtrar por estado. Desde aquí se crea un turno para el día elegido.
export default function ShiftsAdminScreen() {
    return (
        <RequireAuth adminOnly title="Turnos y asignaciones" fallback="/panel">
            <ShiftsAdminContent />
        </RequireAuth>
    )
}

function ShiftsAdminContent() {
    const { fecha } = useLocalSearchParams()
    const { colors, spacing } = useTheme()
    const [date, setDate] = useState(() => (DATE_PATTERN.test(fecha ?? "") ? fecha : todayISO()))
    const [status, setStatus] = useState("all")

    const list = usePagedList(
        ({ page, signal }) => {
            const from = combineDateTime(date, "00:00")
            const to = new Date(combineDateTime(date, "00:00", 1).getTime() - 1)

            return api
                .get(
                    `/admin/shifts${queryString({
                        from: from.toISOString(),
                        to: to.toISOString(),
                        status: status === "all" ? undefined : status,
                        page,
                        limit: PAGE_SIZE
                    })}`,
                    { signal }
                )
                .then((response) => response.data)
        },
        [date, status]
    )
    const { refresh } = list
    const firstFocus = useRef(true)

    // Al volver desde el detalle, la creación o la edición de un turno, la lista se actualiza.
    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false
                return
            }
            refresh()
        }, [refresh])
    )

    const relative = dayLabel(date)
    const longDate = formatLongDate(combineDateTime(date, "12:00"))

    const header = (
        <View style={styles.header}>
            <ScreenHeader title="Turnos y asignaciones" fallback="/panel" />
            <View style={styles.intro}>
                <AppText variant="title" accessibilityRole="header">
                    Turnos
                </AppText>
                <AppText variant="caption" tone="muted">
                    {list.loading
                        ? "Cargando turnos"
                        : `${countLabel(list.total, "turno", "turnos")} · Tolerancia de ${list.meta?.toleranceMinutes ?? "–"} min`}
                </AppText>
            </View>

            <Button
                title="Crear turno"
                icon="add-circle-outline"
                onPress={() => router.push(`/admin/turnos/nuevo?fecha=${date}`)}
            />

            <View style={[styles.day, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <DayButton icon="chevron-back" label="Día anterior" onPress={() => setDate((current) => addDaysToDate(current, -1))} />
                <Pressable
                    onPress={() => setDate(todayISO())}
                    accessibilityRole="button"
                    accessibilityLabel={`${relative ? `${relative}, ` : ""}${longDate}. Toca para volver a hoy`}
                    style={styles.dayLabel}
                >
                    <AppText variant="label" align="center">
                        {relative ?? longDate}
                    </AppText>
                    {relative && (
                        <AppText variant="caption" tone="muted" align="center">
                            {longDate}
                        </AppText>
                    )}
                </Pressable>
                <DayButton icon="chevron-forward" label="Día siguiente" onPress={() => setDate((current) => addDaysToDate(current, 1))} />
            </View>

            <Segmented options={shiftStatusFilters} value={status} onChange={setStatus} accessibilityLabel="Estado del turno" />
        </View>
    )

    return (
        <SafeAreaView edges={["top"]} style={[styles.fill, { backgroundColor: colors.background, paddingTop: spacing.xs }]}>
            <PagedList
                list={list}
                header={header}
                renderItem={({ item }) => <AdminShiftCard shift={item} />}
                loadingLabel="Cargando turnos"
                emptyIcon="calendar-clear-outline"
                emptyTitle="Sin turnos este día"
                emptyDescription="Crea un turno para asignar un conductor y un vehículo a los viajes del día."
            />
        </SafeAreaView>
    )
}

function DayButton({ icon, label, onPress }) {
    const { colors } = useTheme()

    return (
        <Pressable
            onPress={onPress}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={({ pressed }) => [styles.dayButton, { backgroundColor: colors.surfaceAlt, opacity: pressed ? 0.7 : 1 }]}
        >
            <Ionicons name={icon} size={20} color={colors.text} />
        </Pressable>
    )
}

// Un turno de la lista: horario, estado, conductor, vehículo, viajes realizados y resultados ya conocidos.
function AdminShiftCard({ shift }) {
    const { colors } = useTheme()
    const { compliance, vehicle, driver } = shift
    const results = [compliance.start, compliance.end].filter((result) => result.status !== "pending")

    return (
        <Card
            onPress={() => router.push(`/admin/turnos/${shift.id}`)}
            accessibilityLabel={`Turno de ${formatTimeRange(shift.plannedStartAt, shift.plannedEndAt)}, ${driver?.name ?? "sin conductor"}, ${vehicle.code}, ${shift.statusLabel}`}
        >
            <View style={styles.cardHeader}>
                <View style={styles.flex}>
                    <AppText variant="label">{formatTimeRange(shift.plannedStartAt, shift.plannedEndAt)}</AppText>
                    <AppText variant="caption" tone="muted">
                        {`${driver?.name ?? "Conductor eliminado"}${driver?.driverCode ? ` · ${driver.driverCode}` : ""}`}
                    </AppText>
                </View>
                <Badge label={shift.statusLabel} tone={shiftStatusTone(shift.status)} />
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </View>

            <View style={styles.meta}>
                <Ionicons name="bus-outline" size={15} color={colors.muted} />
                <AppText variant="caption" tone="soft" style={styles.flex}>
                    {`${vehicle.code} · ${compliance.performedTrips} de ${countLabel(compliance.plannedTrips, "viaje realizado", "viajes realizados")}`}
                </AppText>
            </View>

            {results.length > 0 && (
                <View style={styles.badges}>
                    {results.map((result) => (
                        <Badge key={result.statusLabel} label={result.statusLabel} tone={complianceTone(result.status)} />
                    ))}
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
    day: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        padding: 8,
        borderWidth: 1,
        borderRadius: 14
    },
    dayButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: "center",
        justifyContent: "center"
    },
    dayLabel: {
        flex: 1,
        gap: 2
    },
    cardHeader: {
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
    }
})
