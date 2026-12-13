// Utilidades de la gestión de turnos del administrador (ADM-03). El formulario trabaja con la fecha
// del turno ("AAAA-MM-DD") y horas ("HH:MM") en la zona horaria del teléfono; al enviar se arman las
// fechas completas. Un turno que termina a una hora menor que la de inicio termina al día siguiente,
// y lo mismo ocurre con los viajes que comienzan antes de la hora de inicio del turno.

export const MAX_SHIFT_HOURS = 16
export const MAX_TRIPS_PER_SHIFT = 30
export const MAX_TOLERANCE_MINUTES = 120
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const pad = (value) => String(value).padStart(2, "0")

export const toLocalDate = (value) => {
    const date = new Date(value)
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export const toLocalTime = (value) => {
    const date = new Date(value)
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

// Fecha local a partir de "AAAA-MM-DD" y "HH:MM", sumando días si corresponde.
export const combineDateTime = (date, time, addDays = 0) => {
    const [year, month, day] = date.split("-").map(Number)
    const [hours, minutes] = time.split(":").map(Number)
    return new Date(year, month - 1, day + addDays, hours, minutes, 0, 0)
}

export const addDaysToDate = (date, days) => toLocalDate(combineDateTime(date, "12:00", days))

const minutesOf = (time) => {
    const [hours, minutes] = time.split(":").map(Number)
    return hours * 60 + minutes
}

// Inicio y término del turno; si la hora de término es menor o igual que la de inicio, termina al día siguiente.
export const shiftWindow = ({ date, startTime, endTime }) => {
    const start = combineDateTime(date, startTime)
    const end = combineDateTime(date, endTime, minutesOf(endTime) <= minutesOf(startTime) ? 1 : 0)
    return { start, end }
}

export const endsNextDay = ({ startTime, endTime }) =>
    TIME_PATTERN.test(startTime ?? "") && TIME_PATTERN.test(endTime ?? "") && minutesOf(endTime) <= minutesOf(startTime)

// Fecha de una hora del turno: las horas anteriores al inicio corresponden al día siguiente.
const shiftTime = (values, time) =>
    combineDateTime(values.date, time, minutesOf(time) < minutesOf(values.startTime) ? 1 : 0)

let tripKey = 0
export const newTrip = (trip = {}) => ({
    key: `viaje-${++tripKey}`,
    routeId: trip.routeId ?? null,
    startTime: trip.startTime ?? "",
    endTime: trip.endTime ?? ""
})

export const emptyShiftValues = (date) => ({
    driverId: null,
    vehicleId: null,
    date,
    startTime: "",
    endTime: "",
    trips: [newTrip()]
})

export const shiftToValues = (shift) => ({
    driverId: shift.driver?.id ?? null,
    vehicleId: shift.vehicle.id,
    date: toLocalDate(shift.plannedStartAt),
    startTime: toLocalTime(shift.plannedStartAt),
    endTime: toLocalTime(shift.plannedEndAt),
    trips: shift.plannedTrips.map((plannedTrip) =>
        newTrip({
            routeId: plannedTrip.route.id,
            startTime: toLocalTime(plannedTrip.plannedStartAt),
            endTime: plannedTrip.plannedEndAt ? toLocalTime(plannedTrip.plannedEndAt) : ""
        })
    )
})

// Ordena los viajes por su hora de inicio dentro del turno; el backend exige que estén en orden.
export const sortTrips = (values) => {
    if (!TIME_PATTERN.test(values.startTime)) return values.trips

    return [...values.trips].sort((a, b) => {
        if (!TIME_PATTERN.test(a.startTime) || !TIME_PATTERN.test(b.startTime)) return 0
        return shiftTime(values, a.startTime) - shiftTime(values, b.startTime)
    })
}

// Validación previa al envío. Devuelve los errores del turno y, en trips, los de cada viaje por posición.
export const validateShift = (values, { now = new Date() } = {}) => {
    const errors = {}
    const tripErrors = {}

    if (!values.driverId) errors.driverId = "Elige el conductor del turno."
    if (!values.vehicleId) errors.vehicleId = "Elige el vehículo del turno."
    if (!DATE_PATTERN.test(values.date ?? "")) errors.date = "Elige la fecha del turno."
    if (!TIME_PATTERN.test(values.startTime ?? "")) errors.startTime = "Indica la hora de inicio."
    if (!TIME_PATTERN.test(values.endTime ?? "")) errors.endTime = "Indica la hora de término."

    let window = null

    if (!errors.date && !errors.startTime && !errors.endTime) {
        window = shiftWindow(values)
        const hours = (window.end - window.start) / 3600000

        if (values.startTime === values.endTime) {
            errors.endTime = "El término debe ser distinto del inicio."
        } else if (hours > MAX_SHIFT_HOURS) {
            errors.endTime = `Un turno puede durar como máximo ${MAX_SHIFT_HOURS} horas.`
        } else if (window.end <= now) {
            errors.endTime = "No se pueden asignar turnos que ya terminaron."
        }
    }

    if (!values.trips.length) {
        errors.trips = "Agrega al menos un viaje al turno."
    } else if (values.trips.length > MAX_TRIPS_PER_SHIFT) {
        errors.trips = `Un turno puede tener como máximo ${MAX_TRIPS_PER_SHIFT} viajes.`
    }

    let previousEnd = null

    values.trips.forEach((trip, index) => {
        const tripError = {}

        if (!trip.routeId) tripError.routeId = "Elige la línea y el sentido."
        if (!TIME_PATTERN.test(trip.startTime)) tripError.startTime = "Indica la hora de inicio."
        if (trip.endTime && !TIME_PATTERN.test(trip.endTime)) tripError.endTime = "Usa el formato HH:MM."

        if (window && !tripError.startTime) {
            const start = shiftTime(values, trip.startTime)

            if (start < window.start || start >= window.end) {
                tripError.startTime = "Debe comenzar dentro del horario del turno."
            } else if (previousEnd && start < previousEnd) {
                tripError.startTime = "Debe comenzar después de que termine el viaje anterior."
            }

            if (!tripError.startTime && trip.endTime && !tripError.endTime) {
                const end = shiftTime(values, trip.endTime)

                if (end <= start || end > window.end) {
                    tripError.endTime = "Debe ser posterior al inicio y no superar el fin del turno."
                }
            }

            if (!tripError.startTime) {
                previousEnd = trip.endTime && !tripError.endTime ? shiftTime(values, trip.endTime) : start
            }
        }

        if (Object.keys(tripError).length) tripErrors[index] = tripError
    })

    if (Object.keys(tripErrors).length) errors.tripItems = tripErrors

    return errors
}

export const shiftPayload = (values) => {
    const { start, end } = shiftWindow(values)

    return {
        driverId: values.driverId,
        vehicleId: values.vehicleId,
        plannedStartAt: start.toISOString(),
        plannedEndAt: end.toISOString(),
        trips: values.trips.map((trip) => ({
            routeId: trip.routeId,
            plannedStartAt: shiftTime(values, trip.startTime).toISOString(),
            plannedEndAt: trip.endTime ? shiftTime(values, trip.endTime).toISOString() : null
        }))
    }
}

// Cambios respecto del turno original. Los viajes se envían completos si cambió cualquiera de ellos;
// el horario se envía completo si cambió la fecha, el inicio o el término.
export const shiftChanges = (payload, original) => {
    const before = shiftPayload(original)
    const changes = {}

    if (payload.driverId !== before.driverId) changes.driverId = payload.driverId
    if (payload.vehicleId !== before.vehicleId) changes.vehicleId = payload.vehicleId
    if (payload.plannedStartAt !== before.plannedStartAt || payload.plannedEndAt !== before.plannedEndAt) {
        changes.plannedStartAt = payload.plannedStartAt
        changes.plannedEndAt = payload.plannedEndAt
    }
    if (JSON.stringify(payload.trips) !== JSON.stringify(before.trips)) changes.trips = payload.trips

    return changes
}

export const shiftStatusFilters = [
    { value: "all", label: "Todos" },
    { value: "planned", label: "Planificados" },
    { value: "in_progress", label: "En curso" },
    { value: "finished", label: "Finalizados" }
]
