import { fieldErrors } from "./validation"

// Reglas y textos del panel del administrador (ADM-02). Los formatos son los mismos que valida el backend.

// Identificador del conductor: entre 3 y 20 letras, números, puntos o guiones.
export const DRIVER_CODE_PATTERN = /^[A-Za-z0-9.-]{3,20}$/
// Identificador del vehículo: el mismo que escribe o lee del QR el pasajero (VIA-01).
export const VEHICLE_CODE_PATTERN = /^[A-Za-z0-9]{1,10}$/
// Patente sin espacios, puntos ni guiones.
export const PLATE_PATTERN = /^[A-Z0-9]{4,8}$/
export const MAX_CAPACITY = 300
export const REASON_MIN_LENGTH = 5
export const REASON_MAX_LENGTH = 500

export const normalizeCode = (value) => value.trim().toUpperCase()
export const normalizePlate = (value) => value.replace(/[\s.-]/g, "").toUpperCase()

// Estados del vehículo que puede asignar el administrador. "En mantenimiento" solo lo asigna él.
export const ADMIN_VEHICLE_STATUSES = [
    { value: "operational", label: "Operativo", description: "Sin problemas para circular." },
    {
        value: "operational_with_notes",
        label: "Operativo con observaciones",
        description: "Puede circular, pero tiene un problema que conviene revisar."
    },
    { value: "maintenance", label: "En mantenimiento", description: "En revisión o reparación. No puede iniciar viajes." },
    { value: "out_of_service", label: "Fuera de servicio", description: "No puede iniciar viajes nuevos." }
]

export const driverStatusTone = (status) => ({ active: "success", disabled: "neutral", pending: "warning" }[status] ?? "neutral")

// Filtro de las listas de conductores y vehículos.
export const ENABLED_FILTERS = [
    { value: "all", label: "Todos" },
    { value: "enabled", label: "Habilitados" },
    { value: "disabled", label: "Deshabilitados" }
]

// Errores de un formulario a partir de la respuesta del backend: los de validación traen la lista de
// campos y los de datos repetidos (409) indican el campo en data.field.
export const formErrorsFrom = (error) => {
    const fields = fieldErrors(error)

    if (error?.data?.field && !fields[error.data.field]) fields[error.data.field] = error.message

    return fields
}

// Solo los campos que cambiaron, para enviar en una edición.
export const changedFields = (values, original) =>
    Object.fromEntries(Object.entries(values).filter(([field, value]) => value !== (original[field] ?? "")))

export const countLabel = (count, singular, plural) => `${count} ${count === 1 ? singular : plural}`
