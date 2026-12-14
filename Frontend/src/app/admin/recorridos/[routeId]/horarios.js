import { useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { router, useLocalSearchParams } from "expo-router"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "../../../../components/AppText"
import { Button } from "../../../../components/Button"
import { Card } from "../../../../components/Card"
import { DateTimeInput } from "../../../../components/DateTimeInput"
import { LineBadge } from "../../../../components/LineBadge"
import { RequireAuth } from "../../../../components/RequireAuth"
import { Screen } from "../../../../components/Screen"
import { ScreenHeader } from "../../../../components/ScreenHeader"
import { ErrorState, Loader, Notice } from "../../../../components/States"
import { useTheme } from "../../../../context/ThemeContext"
import { useToast } from "../../../../context/ToastContext"
import { useApiData } from "../../../../hooks/useApiData"
import { api } from "../../../../api/client"
import {
    MAX_ROUTE_SCHEDULES,
    WEEK_DAYS,
    daysLabel,
    newSchedule,
    schedulesPayload,
    validateSchedules
} from "../../../../lib/network"

// Horarios de funcionamiento de un recorrido (ADM-01): cada tramo indica los días de la semana y la hora de
// inicio y de término. Si termina a una hora menor que la de inicio, funciona hasta el día siguiente.
// Se guardan todos juntos y reemplazan a los anteriores.
export default function RouteSchedulesScreen() {
    return (
        <RequireAuth adminOnly title="Horarios del recorrido" fallback="/admin/lineas">
            <RouteSchedulesContent />
        </RequireAuth>
    )
}

function RouteSchedulesContent() {
    const { routeId } = useLocalSearchParams()
    const route = useApiData(
        ({ signal }) => api.get(`/admin/routes/${routeId}`, { signal }).then((response) => response.data),
        [routeId]
    )
    const fallback = `/admin/recorridos/${routeId}`

    return (
        <Screen>
            <ScreenHeader title="Horarios del recorrido" fallback={fallback} />
            {route.loading && !route.data && <Loader label="Cargando el recorrido" />}
            {route.error && <ErrorState message={route.error} onRetry={route.reload} />}
            {route.data && <SchedulesEditor route={route.data} fallback={fallback} />}
        </Screen>
    )
}

function SchedulesEditor({ route, fallback }) {
    const toast = useToast()
    const [schedules, setSchedules] = useState(() => route.schedules.map((schedule) => newSchedule(schedule)))
    const [errors, setErrors] = useState({})
    const [error, setError] = useState(null)
    const [saving, setSaving] = useState(false)

    const originalKey = JSON.stringify(schedulesPayload(route.schedules.map((schedule) => newSchedule(schedule))))
    const changed = JSON.stringify(schedulesPayload(schedules)) !== originalKey

    const update = (key, changes) => {
        setSchedules((current) => current.map((schedule) => (schedule.key === key ? { ...schedule, ...changes } : schedule)))
        setErrors((current) => {
            if (!current[key]) return current
            const next = { ...current }
            delete next[key]
            return next
        })
    }

    const toggleDay = (schedule, day) =>
        update(schedule.key, {
            days: schedule.days.includes(day) ? schedule.days.filter((item) => item !== day) : [...schedule.days, day]
        })

    // Un tramo nuevo propone los días que aún no tienen horario.
    const add = () => {
        const used = new Set(schedules.flatMap((schedule) => schedule.days))
        const free = WEEK_DAYS.map((day) => day.value).filter((day) => !used.has(day))
        setSchedules((current) => [...current, newSchedule({ days: free.length ? free : [] })])
    }

    const remove = (key) => setSchedules((current) => current.filter((schedule) => schedule.key !== key))

    const save = async () => {
        const nextErrors = validateSchedules(schedules)

        if (Object.keys(nextErrors).length) {
            setErrors(nextErrors)
            toast.error("Revisa los horarios.")
            return
        }

        setSaving(true)
        setError(null)

        try {
            const response = await api.put(`/admin/routes/${route.id}/schedules`, { schedules: schedulesPayload(schedules) })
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
                    Los pasajeros ven estos horarios al consultar la línea.
                </AppText>
            </View>

            {schedules.map((schedule, index) => (
                <ScheduleCard
                    key={schedule.key}
                    schedule={schedule}
                    number={index + 1}
                    errors={errors[schedule.key] ?? {}}
                    onToggleDay={(day) => toggleDay(schedule, day)}
                    onChange={(changes) => update(schedule.key, changes)}
                    onRemove={() => remove(schedule.key)}
                />
            ))}

            {schedules.length === 0 && (
                <Notice tone="info">Sin horarios, los pasajeros no verán cuándo funciona el recorrido.</Notice>
            )}

            {schedules.length < MAX_ROUTE_SCHEDULES && (
                <Button title="Agregar horario" icon="add" variant="secondary" onPress={add} />
            )}

            {error && (
                <Notice tone="danger" title="No se pudieron guardar los horarios">
                    {error}
                </Notice>
            )}

            <Button title="Guardar horarios" icon="save-outline" onPress={save} loading={saving} disabled={!changed} />
        </>
    )
}

function ScheduleCard({ schedule, number, errors, onToggleDay, onChange, onRemove }) {
    const { colors } = useTheme()
    const overnight = Boolean(schedule.startTime && schedule.endTime && schedule.endTime < schedule.startTime)

    return (
        <Card>
            <View style={styles.cardHeader}>
                <View style={styles.flex}>
                    <AppText variant="label">{`Horario ${number}`}</AppText>
                    <AppText variant="caption" tone="muted">
                        {schedule.days.length ? daysLabel(schedule.days) : "Sin días"}
                    </AppText>
                </View>
                <Pressable
                    onPress={onRemove}
                    accessibilityRole="button"
                    accessibilityLabel={`Quitar el horario ${number}`}
                    hitSlop={6}
                    style={styles.remove}
                >
                    <Ionicons name="trash-outline" size={18} color={colors.danger} />
                    <AppText variant="caption" tone="danger" weight="semibold">
                        Quitar
                    </AppText>
                </Pressable>
            </View>

            <View
                style={styles.days}
                accessibilityRole="group"
                accessibilityLabel={`Días del horario ${number}`}
            >
                {WEEK_DAYS.map((day) => (
                    <DayChip
                        key={day.value}
                        day={day}
                        selected={schedule.days.includes(day.value)}
                        onPress={() => onToggleDay(day.value)}
                    />
                ))}
            </View>
            {errors.days && (
                <AppText variant="caption" tone="danger">
                    {errors.days}
                </AppText>
            )}

            <View style={styles.times}>
                <View style={styles.flex}>
                    <DateTimeInput
                        label="Inicio"
                        accessibilityLabel={`Inicio del horario ${number}`}
                        mode="time"
                        value={schedule.startTime}
                        onChange={(value) => onChange({ startTime: value })}
                        error={errors.startTime}
                    />
                </View>
                <View style={styles.flex}>
                    <DateTimeInput
                        label="Término"
                        accessibilityLabel={`Término del horario ${number}`}
                        mode="time"
                        value={schedule.endTime}
                        onChange={(value) => onChange({ endTime: value })}
                        error={errors.endTime}
                    />
                </View>
            </View>
            {overnight && (
                <AppText variant="caption" tone="muted">
                    Funciona hasta el día siguiente.
                </AppText>
            )}
        </Card>
    )
}

function DayChip({ day, selected, onPress }) {
    const { colors } = useTheme()

    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={day.label}
            style={({ pressed }) => [
                styles.day,
                {
                    backgroundColor: selected ? colors.primary : colors.surfaceAlt,
                    borderColor: selected ? colors.primary : colors.border,
                    opacity: pressed ? 0.8 : 1
                }
            ]}
        >
            <AppText variant="label" weight="bold" style={{ color: selected ? colors.onPrimary : colors.textSoft }}>
                {day.short}
            </AppText>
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
    cardHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10
    },
    remove: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4
    },
    days: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6
    },
    day: {
        width: 36,
        height: 36,
        borderRadius: 18,
        borderWidth: 1,
        alignItems: "center",
        justifyContent: "center"
    },
    times: {
        flexDirection: "row",
        gap: 12
    }
})
