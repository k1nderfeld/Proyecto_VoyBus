// Utilidades de la gestión de líneas, recorridos y paraderos (ADM-01).

export const NETWORK_CODE_PATTERN = /^[A-Za-z0-9-]{1,10}$/
export const COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/
export const NAME_MIN_LENGTH = 2
export const NAME_MAX_LENGTH = 80
export const MIN_ROUTE_STOPS = 2
export const MAX_ROUTE_STOPS = 100
export const MAX_ROUTE_SCHEDULES = 20

// Colores sugeridos para una línea nueva; también se puede escribir cualquier color #RRGGBB.
export const LINE_COLORS = ["#1E88E5", "#43A047", "#E53935", "#FB8C00", "#8E24AA", "#00897B", "#F4511E", "#3949AB"]

export const LINE_STATUS_OPTIONS = [
    { value: "active", label: "En servicio" },
    { value: "suspended", label: "Suspendida" },
    { value: "inactive", label: "Fuera de servicio" }
]

export const LINE_FILTERS = [
    { value: "all", label: "Todas" },
    { value: "active", label: "En servicio" },
    { value: "suspended", label: "Suspendidas" },
    { value: "inactive", label: "Fuera de servicio" }
]

// Qué significa cada estado de una línea, para el formulario.
export const LINE_STATUS_HINTS = {
    active: "Se muestra a los pasajeros y se puede usar en turnos.",
    suspended: "Se muestra a los pasajeros con un aviso de servicio suspendido. Los conductores no pueden iniciar viajes en ella.",
    inactive: "Deja de mostrarse a los pasajeros y no se puede usar en turnos nuevos."
}

export const ACTIVE_FILTERS = [
    { value: "all", label: "Todos" },
    { value: "active", label: "Activos" },
    { value: "inactive", label: "Inactivos" }
]

export const DIRECTION_OPTIONS = [
    { value: "outbound", label: "Ida" },
    { value: "inbound", label: "Regreso" }
]

export const ROUTE_STATUS_OPTIONS = [
    { value: "active", label: "Activo" },
    { value: "inactive", label: "Inactivo" }
]

export const WEEK_DAYS = [
    { value: 1, short: "L", label: "Lunes" },
    { value: 2, short: "M", label: "Martes" },
    { value: 3, short: "X", label: "Miércoles" },
    { value: 4, short: "J", label: "Jueves" },
    { value: 5, short: "V", label: "Viernes" },
    { value: 6, short: "S", label: "Sábado" },
    { value: 7, short: "D", label: "Domingo" }
]

export const networkStatusTone = (status) => ({ active: "success", suspended: "warning" }[status] ?? "neutral")

export const normalizeNetworkCode = (value) => value.trim().toUpperCase()

export const validateCode = (value) =>
    NETWORK_CODE_PATTERN.test(value) ? null : "Usa entre 1 y 10 letras, números o guiones, sin espacios."

export const validateName = (value) =>
    value.length >= NAME_MIN_LENGTH && value.length <= NAME_MAX_LENGTH
        ? null
        : `Escribe entre ${NAME_MIN_LENGTH} y ${NAME_MAX_LENGTH} caracteres.`

// Acepta coma o punto decimal, como se escribe en el teléfono.
export const parseCoordinate = (value) => {
    const text = String(value ?? "").trim().replace(",", ".")
    return text === "" ? NaN : Number(text)
}

export const validateCoordinate = (value, max, label) => {
    const number = parseCoordinate(value)
    return Number.isFinite(number) && Math.abs(number) <= max ? null : `${label} debe ser un número entre -${max} y ${max}.`
}

export const formatCoordinates = (latitude, longitude) =>
    `${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)}`

// Resumen de un horario, por ejemplo "06:00 – 23:00"; si termina pasada la medianoche se indica.
export const scheduleRange = (schedule) =>
    `${schedule.startTime} – ${schedule.endTime}${schedule.endTime <= schedule.startTime ? " (día siguiente)" : ""}`

export const daysLabel = (days) => {
    const sorted = [...days].sort((a, b) => a - b)
    const key = sorted.join(",")

    if (key === "1,2,3,4,5,6,7") return "Todos los días"
    if (key === "1,2,3,4,5") return "Lunes a viernes"
    if (key === "6,7") return "Sábado y domingo"

    return sorted.map((day) => WEEK_DAYS.find((item) => item.value === day)?.label ?? day).join(", ")
}

let scheduleKey = 0

export const newSchedule = (values = {}) => ({
    key: `horario-${++scheduleKey}`,
    days: values.days ?? [1, 2, 3, 4, 5],
    startTime: values.startTime ?? "",
    endTime: values.endTime ?? ""
})

// Errores por horario: { [key]: { days, startTime, endTime } }. Sin errores devuelve un objeto vacío.
export const validateSchedules = (schedules) => {
    const errors = {}

    for (const schedule of schedules) {
        const item = {}

        if (!schedule.days.length) item.days = "Elige al menos un día."
        if (!schedule.startTime) item.startTime = "Indica la hora de inicio."
        if (!schedule.endTime) item.endTime = "Indica la hora de término."
        else if (schedule.startTime && schedule.endTime === schedule.startTime) {
            item.endTime = "Debe ser distinta de la hora de inicio."
        }

        if (Object.keys(item).length) errors[schedule.key] = item
    }

    return errors
}

export const schedulesPayload = (schedules) =>
    schedules.map((schedule) => ({
        days: [...schedule.days].sort((a, b) => a - b),
        startTime: schedule.startTime,
        endTime: schedule.endTime
    }))

export const tripsInProgressLabel = (count) =>
    count === 1 ? "1 viaje en curso" : `${count} viajes en curso`
