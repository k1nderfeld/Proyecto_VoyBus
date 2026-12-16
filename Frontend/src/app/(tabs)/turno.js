import { useCallback, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"
import { router, useFocusEffect } from "expo-router"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "../../components/AppText"
import { Badge } from "../../components/Badge"
import { Button } from "../../components/Button"
import { Card } from "../../components/Card"
import { Fact } from "../../components/Fact"
import { LineBadge } from "../../components/LineBadge"
import { ListItem } from "../../components/ListItem"
import { LocationNotice } from "../../components/LocationNotice"
import { NotificationBell } from "../../components/NotificationBell"
import { RequireAuth } from "../../components/RequireAuth"
import { Screen } from "../../components/Screen"
import { EmptyState, ErrorState, Loader, Notice } from "../../components/States"
import { useDriverTrip } from "../../context/DriverTripContext"
import { useTheme } from "../../context/ThemeContext"
import { useToast } from "../../context/ToastContext"
import { useApiData } from "../../hooks/useApiData"
import { api } from "../../api/client"
import { formatLongDate, formatTime } from "../../lib/format"
import {
    complianceTone,
    formatTimeRange,
    plannedTripStatusTone,
    shiftStatusTone,
    tripStartErrorMessage,
    vehicleBlocksTrips,
    vehicleStatusTone
} from "../../lib/driver"

// Asignación del conductor (VEH-01): turno vigente con su vehículo, horario y viajes planificados.
// Desde aquí se inicia el siguiente viaje del turno.
// VEH-03: inicio y término del turno con el estado del vehículo, incidencias y acceso a los turnos.
export default function ShiftTab() {
    return (
        <RequireAuth driverOnly title="Turno" fallback="/">
            <ShiftContent />
        </RequireAuth>
    )
}

function ShiftContent() {
    const toast = useToast()
    const driverTrip = useDriverTrip()
    const [startingId, setStartingId] = useState(null)
    const [startError, setStartError] = useState(null)
    const currentTripId = driverTrip.trip?.id ?? null

    // Se vuelve a pedir al iniciar o finalizar un viaje, para que el estado de cada viaje quede al día.
    const assignment = useApiData(
        ({ signal }) => api.get("/driver/assignment", { signal }).then((response) => response.data),
        [currentTripId]
    )
    const reload = assignment.reload
    const firstFocus = useRef(true)

    // Al volver a la pestaña (por ejemplo desde la pantalla del viaje) se actualiza la asignación.
    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false
                return
            }
            reload()
        }, [reload])
    )

    const shift = assignment.data

    const startTrip = async (plannedTrip) => {
        setStartingId(plannedTrip.id)
        setStartError(null)

        try {
            const response = await driverTrip.startTrip(plannedTrip.id)
            toast.success(response.message)
            router.push("/conductor/viaje")
        } catch (error) {
            // Los errores del teléfono (permiso o GPS) no traen status; los del backend sí.
            setStartError({ message: tripStartErrorMessage(error), fromLocation: error.status === undefined })
            reload()
        } finally {
            setStartingId(null)
        }
    }

    if (assignment.loading && !shift) {
        return (
            <Screen>
                <Header />
                <Loader label="Cargando tu turno" />
            </Screen>
        )
    }

    if (assignment.error && !shift) {
        return (
            <Screen>
                <Header />
                <ErrorState message={assignment.error} onRetry={reload} />
            </Screen>
        )
    }

    if (!shift) {
        return (
            <Screen refreshing={assignment.loading} onRefresh={reload}>
                <Header />
                <EmptyState
                    icon="calendar-outline"
                    title="No tienes turnos asignados"
                    description="Cuando el administrador te asigne un turno, aparecerá aquí con su vehículo y sus viajes."
                    actionLabel="Ver turnos anteriores"
                    onAction={() => router.push("/conductor/turnos?scope=past")}
                />
            </Screen>
        )
    }

    const blockedVehicle = vehicleBlocksTrips(shift.vehicle.status)
    const canStart = shift.status === "in_progress" && !driverTrip.trip && !blockedVehicle
    const performed = shift.plannedTrips.filter((plannedTrip) => plannedTrip.status !== "pending").length

    return (
        <Screen refreshing={assignment.loading} onRefresh={reload}>
            <Header date={shift.plannedStartAt} />

            {driverTrip.trip && <CurrentTripCard trip={driverTrip.trip} />}

            <ShiftCard shift={shift} />

            {shift.status === "planned" && <StartShiftCard shift={shift} />}

            {shift.status === "in_progress" && <ShiftActions shift={shift} tripInProgress={Boolean(driverTrip.trip)} />}

            {shift.compliance.start.canJustify && !shift.compliance.start.justification && (
                <Notice tone="warning" title={shift.compliance.start.statusLabel}>
                    <AppText variant="caption" tone="soft">
                        Puedes explicar el motivo del atraso en el detalle del turno.
                    </AppText>
                    <Button
                        title="Justificar"
                        size="sm"
                        variant="ghost"
                        onPress={() => router.push(`/conductor/turnos/${shift.id}`)}
                        style={styles.inlineButton}
                    />
                </Notice>
            )}

            {blockedVehicle && (
                <Notice tone="danger" title="Vehículo sin viajes nuevos">
                    {`El vehículo ${shift.vehicle.code} está ${shift.vehicle.statusLabel.toLowerCase()}, por lo que no puede iniciar viajes nuevos.`}
                </Notice>
            )}

            {startError?.fromLocation && <LocationNotice title="No se pudo iniciar el viaje" message={startError.message} />}
            {startError && !startError.fromLocation && (
                <Notice tone="danger" title="No se pudo iniciar el viaje">
                    {startError.message}
                </Notice>
            )}

            <View style={styles.section}>
                <View style={styles.sectionHeader}>
                    <AppText variant="subtitle">Viajes del turno</AppText>
                    <AppText variant="caption" tone="muted">
                        {`${performed} de ${shift.plannedTrips.length} iniciados`}
                    </AppText>
                </View>

                {shift.plannedTrips.map((plannedTrip) => (
                    <PlannedTripCard
                        key={plannedTrip.id}
                        plannedTrip={plannedTrip}
                        isNext={plannedTrip.id === shift.nextPlannedTripId}
                        canStart={canStart}
                        starting={startingId === plannedTrip.id}
                        onStart={() => startTrip(plannedTrip)}
                    />
                ))}
            </View>

            <Notice tone="info" title="Ubicación durante el viaje">
                Al iniciar un viaje, la app comparte la ubicación del teléfono hasta que lo finalices. Mantén la app
                abierta: la pantalla quedará encendida mientras dure el viaje.
            </Notice>

            <Card>
                <ListItem
                    icon="calendar-outline"
                    title="Mis turnos"
                    description="Turnos próximos y anteriores, con su cumplimiento"
                    onPress={() => router.push("/conductor/turnos")}
                />
                <ListItem
                    icon="warning-outline"
                    title="Incidencias"
                    description="Problemas del vehículo o del recorrido informados"
                    onPress={() => router.push("/conductor/incidencias")}
                />
            </Card>
        </Screen>
    )
}

function Header({ date }) {
    return (
        <View style={styles.headerRow}>
            <View style={styles.header}>
                <AppText variant="title" accessibilityRole="header">
                    Turno
                </AppText>
                <AppText variant="caption" tone="muted">
                    {date ? formatLongDate(date) : "Tu asignación de hoy"}
                </AppText>
            </View>
            <NotificationBell />
        </View>
    )
}

function CurrentTripCard({ trip }) {
    const { colors } = useTheme()
    const nextStop = trip.progress?.nextStop

    return (
        <Card
            onPress={() => router.push("/conductor/viaje")}
            accessibilityLabel={`Ver el viaje en curso de la línea ${trip.line.code}`}
            style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }}
        >
            <View style={styles.row}>
                <LineBadge code={trip.line.code} color={trip.line.color} />
                <View style={styles.flex}>
                    <AppText variant="overline" tone="primary">
                        Viaje en curso
                    </AppText>
                    <AppText variant="label">{`${trip.route.directionLabel} · ${trip.route.name}`}</AppText>
                    <AppText variant="caption" tone="soft">
                        {nextStop ? `Próximo paradero: ${nextStop.name}` : "Llegaste al último paradero del recorrido."}
                    </AppText>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.primary} />
            </View>
        </Card>
    )
}

function ShiftCard({ shift }) {
    const { colors, radius } = useTheme()
    const { vehicle } = shift

    return (
        <Card>
            <View style={styles.row}>
                <View style={[styles.icon, { backgroundColor: colors.primarySoft, borderRadius: radius.md }]}>
                    <Ionicons name="bus" size={22} color={colors.primary} />
                </View>
                <View style={styles.flex}>
                    <AppText variant="subtitle">{vehicle.code}</AppText>
                    <AppText variant="caption" tone="muted">
                        Patente {vehicle.plate}
                    </AppText>
                </View>
                <Badge label={shift.statusLabel} tone={shiftStatusTone(shift.status)} />
            </View>

            <View style={styles.facts}>
                <Fact icon="time-outline" label="Horario del turno" value={formatTimeRange(shift.plannedStartAt, shift.plannedEndAt)} />
                {shift.actualStartAt && (
                    <Fact icon="play-circle-outline" label="Inicio registrado" value={formatTime(shift.actualStartAt)}>
                        <Badge label={shift.compliance.start.statusLabel} tone={complianceTone(shift.compliance.start.status)} />
                    </Fact>
                )}
                <Fact icon="construct-outline" label="Estado del vehículo">
                    <Badge label={vehicle.statusLabel} tone={vehicleStatusTone(vehicle.status)} />
                </Fact>
                {shift.vehicleReception?.notes && (
                    <Fact icon="document-text-outline" label="Observaciones al recibirlo" value={shift.vehicleReception.notes} />
                )}
            </View>
        </Card>
    )
}

// Turno planificado (VEH-03): se inicia informando el estado en que se recibe el vehículo. El backend
// permite hacerlo desde una hora antes del inicio planificado.
function StartShiftCard({ shift }) {
    const [now] = useState(() => Date.now())
    const availableFrom = new Date(shift.tripsAvailableFrom).getTime()
    const tooEarly = now < availableFrom

    return (
        <Card>
            <View style={styles.cardText}>
                <AppText variant="subtitle">Turno sin iniciar</AppText>
                <AppText variant="caption" tone="muted">
                    {tooEarly
                        ? `Podrás iniciarlo desde las ${formatTime(shift.tripsAvailableFrom)}. Debes iniciar el turno antes de comenzar sus viajes.`
                        : "Inicia el turno informando el estado en que recibes el vehículo. Después podrás comenzar sus viajes."}
                </AppText>
            </View>
            <Button
                title="Iniciar turno"
                icon="play-outline"
                disabled={tooEarly}
                onPress={() => router.push(`/conductor/estado-vehiculo?turno=${shift.id}&accion=iniciar`)}
            />
        </Card>
    )
}

// Acciones del turno en curso (VEH-03): informar una incidencia y terminar el turno. El turno no se
// puede terminar con un viaje en curso.
function ShiftActions({ shift, tripInProgress }) {
    return (
        <Card>
            <AppText variant="subtitle">Acciones del turno</AppText>
            <Button
                title="Informar incidencia"
                icon="warning-outline"
                variant="secondary"
                onPress={() => router.push("/conductor/incidencias/nueva")}
            />
            <Button
                title="Terminar turno"
                icon="stop-circle-outline"
                variant="ghost"
                disabled={tripInProgress}
                onPress={() => router.push(`/conductor/estado-vehiculo?turno=${shift.id}&accion=terminar`)}
            />
            {tripInProgress && (
                <AppText variant="caption" tone="muted" align="center">
                    Finaliza el viaje en curso para terminar el turno.
                </AppText>
            )}
        </Card>
    )
}

function PlannedTripCard({ plannedTrip, isNext, canStart, starting, onStart }) {
    const { colors } = useTheme()
    const { line, route, trip } = plannedTrip

    return (
        <Card style={isNext && canStart ? { borderColor: colors.primary } : undefined}>
            <View style={styles.row}>
                <LineBadge code={line.code} color={line.color} />
                <View style={styles.flex}>
                    <AppText variant="label">{`Viaje ${plannedTrip.position} · ${route.directionLabel}`}</AppText>
                    <AppText variant="caption" tone="muted" numberOfLines={1}>
                        {route.name}
                    </AppText>
                </View>
                <Badge label={plannedTrip.statusLabel} tone={plannedTripStatusTone(plannedTrip.status)} />
            </View>

            <View style={styles.facts}>
                <Fact icon="calendar-outline" label="Horario planificado" value={formatTimeRange(plannedTrip.plannedStartAt, plannedTrip.plannedEndAt)} />
                {trip && (
                    <Fact
                        icon="flag-outline"
                        label={trip.endedAt ? "Realizado" : "Iniciado"}
                        value={trip.endedAt ? formatTimeRange(trip.startedAt, trip.endedAt) : formatTime(trip.startedAt)}
                    />
                )}
            </View>

            {plannedTrip.status === "in_progress" && (
                <Button title="Ver viaje en curso" icon="navigate-outline" variant="secondary" onPress={() => router.push("/conductor/viaje")} />
            )}
            {isNext && canStart && (
                <Button title="Iniciar viaje" icon="play-outline" onPress={onStart} loading={starting} />
            )}
        </Card>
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
    section: {
        gap: 12
    },
    sectionHeader: {
        flexDirection: "row",
        alignItems: "baseline",
        justifyContent: "space-between",
        gap: 8
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12
    },
    icon: {
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center"
    },
    flex: {
        flex: 1,
        gap: 2
    },
    facts: {
        gap: 10
    },
    cardText: {
        gap: 4
    },
    inlineButton: {
        alignSelf: "flex-start",
        marginTop: 4
    }
})
