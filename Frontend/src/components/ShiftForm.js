import { useMemo, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { Button } from "./Button"
import { Card } from "./Card"
import { DateTimeInput } from "./DateTimeInput"
import { LineBadge } from "./LineBadge"
import { SelectField } from "./SelectField"
import { useTheme } from "../context/ThemeContext"
import { useToast } from "../context/ToastContext"
import { useApiData } from "../hooks/useApiData"
import { api } from "../api/client"
import { formErrorsFrom } from "../lib/admin"
import {
    MAX_TRIPS_PER_SHIFT,
    TIME_PATTERN,
    endsNextDay,
    newTrip,
    shiftChanges,
    shiftPayload,
    sortTrips,
    validateShift
} from "../lib/shifts"

// Estados con los que un vehículo puede recibir turnos: operativo, con o sin observaciones.
const ASSIGNABLE_STATUSES = ["operational", "operational_with_notes"]

// Opciones del formulario: conductores habilitados, vehículos habilitados (los que no están operativos
// aparecen sin poder elegirse) y los recorridos de cada línea. current agrega el conductor y el vehículo
// del turno que se edita, aunque ya no se puedan asignar, para mostrarlos como elegidos.
function useShiftOptions(current) {
    const drivers = useApiData(
        ({ signal }) => api.get("/admin/drivers?status=active&limit=50", { signal }).then((response) => response.data.items),
        []
    )
    const vehicles = useApiData(
        ({ signal }) => api.get("/admin/vehicles?enabled=true&limit=50", { signal }).then((response) => response.data.items),
        []
    )
    const routes = useApiData(async ({ signal }) => {
        const lines = await api.get("/lines?limit=50", { signal }).then((response) => response.data.items)
        const details = await Promise.all(
            lines.map((line) => api.get(`/lines/${line.id}`, { signal }).then((response) => response.data))
        )
        return details.flatMap((line) => line.routes.map((route) => ({ ...route, line })))
    }, [])

    const driverOptions = useMemo(() => {
        if (!drivers.data) return null
        const options = drivers.data.map((driver) => ({
            value: driver.id,
            label: driver.name,
            description: [driver.driverCode, driver.email ?? driver.phone].filter(Boolean).join(" · ")
        }))
        if (current?.driver && !options.some((option) => option.value === current.driver.id)) {
            options.unshift({
                value: current.driver.id,
                label: current.driver.name,
                description: current.driver.driverCode,
                disabled: true,
                disabledReason: "Ya no está habilitado para recibir turnos."
            })
        }
        return options
    }, [drivers.data, current])

    const vehicleOptions = useMemo(() => {
        if (!vehicles.data) return null
        const options = vehicles.data.map((vehicle) => {
            const assignable = ASSIGNABLE_STATUSES.includes(vehicle.status)
            return {
                value: vehicle.id,
                label: vehicle.code,
                description: `Patente ${vehicle.plate} · ${vehicle.capacity} pasajeros · ${vehicle.statusLabel}`,
                searchText: vehicle.plate,
                disabled: !assignable,
                disabledReason: assignable ? null : `No se puede asignar: está ${vehicle.statusLabel.toLowerCase()}.`
            }
        })
        if (current?.vehicle && !options.some((option) => option.value === current.vehicle.id)) {
            options.unshift({
                value: current.vehicle.id,
                label: current.vehicle.code,
                description: `Patente ${current.vehicle.plate}`,
                disabled: true,
                disabledReason: "El vehículo está deshabilitado."
            })
        }
        return options
    }, [vehicles.data, current])

    const routeOptions = useMemo(
        () =>
            routes.data?.map((route) => ({
                value: route.id,
                label: `Línea ${route.line.code} · ${route.directionLabel}`,
                description: route.line.status === "active" ? route.name : `${route.name} · ${route.line.statusLabel}`,
                searchText: route.line.name,
                leading: <LineBadge code={route.line.code} color={route.line.color} size="sm" />
            })) ?? null,
        [routes.data]
    )

    return { drivers, vehicles, routes, driverOptions, vehicleOptions, routeOptions }
}

// Formulario del turno (ADM-03): conductor, vehículo, fecha, horario y los viajes en orden, cada uno
// con su línea, sentido y horario previsto. Al guardar, los viajes se ordenan por su hora de inicio.
// initialValues: valores de lib/shifts (emptyShiftValues o shiftToValues). shift: turno que se edita.
// onSubmit recibe los datos a enviar (en una edición, solo los que cambiaron).
export function ShiftForm({ initialValues, shift, onSubmit, onSaved }) {
    const toast = useToast()
    const editing = Boolean(shift)
    const [values, setValues] = useState(initialValues)
    const [errors, setErrors] = useState({})
    const [saving, setSaving] = useState(false)
    const options = useShiftOptions(shift)

    const update = (field) => (value) => {
        setValues((current) => ({ ...current, [field]: value }))
        setErrors((current) => ({ ...current, [field]: undefined }))
    }

    const updateTrip = (key, field) => (value) => {
        setValues((current) => ({
            ...current,
            trips: current.trips.map((trip) => (trip.key === key ? { ...trip, [field]: value } : trip))
        }))
        setErrors((current) => ({ ...current, tripItems: undefined, trips: undefined }))
    }

    const addTrip = () => {
        setValues((current) => {
            const last = current.trips[current.trips.length - 1]
            const suggested = last?.endTime || (current.trips.length ? "" : current.startTime)
            return { ...current, trips: [...current.trips, newTrip({ routeId: null, startTime: suggested })] }
        })
        setErrors((current) => ({ ...current, trips: undefined }))
    }

    const removeTrip = (key) => {
        setValues((current) => ({ ...current, trips: current.trips.filter((trip) => trip.key !== key) }))
        setErrors((current) => ({ ...current, tripItems: undefined }))
    }

    const complete = Object.keys(validateShift(values, { now: new Date(0) })).length === 0
    const changes = editing && complete ? shiftChanges(shiftPayload(values), initialValues) : null
    const hasChanges = !editing || !changes || Object.keys(changes).length > 0

    const submit = async () => {
        const sorted = { ...values, trips: sortTrips(values) }
        setValues(sorted)

        const nextErrors = validateShift(sorted)
        if (Object.keys(nextErrors).length) {
            setErrors(nextErrors)
            toast.error("Revisa los datos del turno.")
            return
        }

        const payload = shiftPayload(sorted)
        const body = editing ? shiftChanges(payload, initialValues) : payload

        setSaving(true)
        setErrors({})

        try {
            const response = await onSubmit(body)
            toast.success(response.message)
            onSaved?.(response.data)
        } catch (requestError) {
            const fields = formErrorsFrom(requestError)
            const position = requestError.data?.position
            const nextServerErrors = {
                driverId: fields.driverId,
                vehicleId: fields.vehicleId,
                startTime: fields.plannedStartAt,
                endTime: fields.plannedEndAt,
                trips: fields.trips
            }
            if (position) nextServerErrors.tripItems = { [position - 1]: { general: requestError.message } }
            else if (!Object.values(nextServerErrors).some(Boolean)) nextServerErrors.general = requestError.message
            setErrors(nextServerErrors)
            toast.error(requestError.message)
        } finally {
            setSaving(false)
        }
    }

    return (
        <View style={styles.form}>
            <Card>
                <AppText variant="subtitle">Conductor y vehículo</AppText>
                <SelectField
                    label="Conductor"
                    title="Elegir conductor"
                    icon="person-outline"
                    placeholder="Elegir conductor"
                    searchPlaceholder="Buscar por nombre o identificador"
                    hint="Solo conductores habilitados."
                    value={values.driverId}
                    options={options.driverOptions}
                    onChange={update("driverId")}
                    error={errors.driverId}
                    loading={options.drivers.loading}
                    loadError={options.drivers.error}
                    onRetry={options.drivers.reload}
                />
                <SelectField
                    label="Vehículo"
                    title="Elegir vehículo"
                    icon="bus-outline"
                    placeholder="Elegir vehículo"
                    searchPlaceholder="Buscar por identificador o patente"
                    hint="Solo vehículos operativos, con o sin observaciones."
                    value={values.vehicleId}
                    options={options.vehicleOptions}
                    onChange={update("vehicleId")}
                    error={errors.vehicleId}
                    loading={options.vehicles.loading}
                    loadError={options.vehicles.error}
                    onRetry={options.vehicles.reload}
                />
            </Card>

            <Card>
                <AppText variant="subtitle">Horario del turno</AppText>
                <DateTimeInput
                    label="Fecha"
                    mode="date"
                    value={values.date}
                    onChange={update("date")}
                    error={errors.date}
                    minimumDate={new Date()}
                />
                <View style={styles.row}>
                    <DateTimeInput
                        label="Inicio"
                        accessibilityLabel="Inicio del turno"
                        mode="time"
                        value={values.startTime}
                        onChange={update("startTime")}
                        error={errors.startTime}
                    />
                    <DateTimeInput
                        label="Término"
                        accessibilityLabel="Término del turno"
                        mode="time"
                        value={values.endTime}
                        onChange={update("endTime")}
                        error={errors.endTime}
                    />
                </View>
                {endsNextDay(values) && !errors.endTime && (
                    <AppText variant="caption" tone="muted">
                        El turno termina al día siguiente.
                    </AppText>
                )}
            </Card>

            <Card>
                <View style={styles.cardHeader}>
                    <AppText variant="subtitle">Viajes</AppText>
                    <AppText variant="caption" tone="muted">
                        {`${values.trips.length} de ${MAX_TRIPS_PER_SHIFT}`}
                    </AppText>
                </View>
                <AppText variant="caption" tone="muted">
                    Al guardar, los viajes se ordenan según su hora de inicio. El término es opcional.
                </AppText>
                {values.trips.map((trip, index) => (
                    <TripFields
                        key={trip.key}
                        trip={trip}
                        index={index}
                        errors={errors.tripItems?.[index]}
                        routeOptions={options.routeOptions}
                        routes={options.routes}
                        canRemove={values.trips.length > 1}
                        onChange={(field) => updateTrip(trip.key, field)}
                        onRemove={() => removeTrip(trip.key)}
                    />
                ))}
                {errors.trips && (
                    <AppText variant="caption" tone="danger">
                        {errors.trips}
                    </AppText>
                )}
                {values.trips.length < MAX_TRIPS_PER_SHIFT && (
                    <Button title="Agregar viaje" icon="add" variant="secondary" size="sm" onPress={addTrip} />
                )}
            </Card>

            {errors.general && (
                <AppText variant="caption" tone="danger" align="center">
                    {errors.general}
                </AppText>
            )}

            <Button
                title={editing ? "Guardar cambios" : "Crear turno"}
                icon={editing ? "save-outline" : "calendar-outline"}
                onPress={submit}
                loading={saving}
                disabled={!hasChanges}
            />
        </View>
    )
}

function TripFields({ trip, index, errors, routeOptions, routes, canRemove, onChange, onRemove }) {
    const { colors, radius } = useTheme()
    const invalidTime = trip.endTime && !TIME_PATTERN.test(trip.endTime)

    return (
        <View style={[styles.trip, { backgroundColor: colors.surfaceAlt, borderRadius: radius.md }]}>
            <View style={styles.cardHeader}>
                <AppText variant="label">{`Viaje ${index + 1}`}</AppText>
                {canRemove && (
                    <Pressable
                        onPress={onRemove}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel={`Quitar el viaje ${index + 1}`}
                        style={styles.remove}
                    >
                        <Ionicons name="trash-outline" size={18} color={colors.danger} />
                        <AppText variant="caption" tone="danger">
                            Quitar
                        </AppText>
                    </Pressable>
                )}
            </View>
            {errors?.general && (
                <AppText variant="caption" tone="danger">
                    {errors.general}
                </AppText>
            )}
            <SelectField
                label="Línea y sentido"
                accessibilityLabel={`Línea y sentido del viaje ${index + 1}`}
                title="Elegir recorrido"
                icon="git-branch-outline"
                placeholder="Elegir recorrido"
                searchPlaceholder="Buscar por línea o recorrido"
                value={trip.routeId}
                options={routeOptions}
                onChange={onChange("routeId")}
                error={errors?.routeId}
                loading={routes.loading}
                loadError={routes.error}
                onRetry={routes.reload}
            />
            <View style={styles.row}>
                <DateTimeInput
                    label="Inicio"
                    accessibilityLabel={`Inicio del viaje ${index + 1}`}
                    mode="time"
                    value={trip.startTime}
                    onChange={onChange("startTime")}
                    error={errors?.startTime}
                />
                <DateTimeInput
                    label="Término"
                    accessibilityLabel={`Término del viaje ${index + 1}`}
                    mode="time"
                    value={trip.endTime}
                    onChange={onChange("endTime")}
                    error={errors?.endTime ?? (invalidTime ? "Usa el formato HH:MM." : null)}
                />
            </View>
            {trip.endTime ? (
                <Button
                    title="Quitar hora de término"
                    variant="ghost"
                    size="sm"
                    onPress={() => onChange("endTime")("")}
                    accessibilityLabel={`Quitar la hora de término del viaje ${index + 1}`}
                    style={styles.clear}
                />
            ) : null}
        </View>
    )
}

const styles = StyleSheet.create({
    form: {
        gap: 16
    },
    row: {
        flexDirection: "row",
        gap: 12
    },
    cardHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8
    },
    trip: {
        gap: 12,
        padding: 12
    },
    remove: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4
    },
    clear: {
        alignSelf: "flex-start"
    }
})
