// Utilidades del viaje del pasajero (VIA-01, VIA-02, VIA-03).

// Mismo formato que valida el backend al vincularse: hasta 10 letras o números.
export const VEHICLE_CODE_PATTERN = /^[A-Za-z0-9]{1,10}$/
export const VEHICLE_CODE_MAX_LENGTH = 10

// Vinculación del invitado. Se guarda en el teléfono para recuperarla al volver a abrir la app.
export const GUEST_TOKEN_KEY = "voybus.invitado.vinculacion"

export const normalizeVehicleCode = (value) => String(value ?? "").trim().toUpperCase()

export const isVehicleCode = (value) => VEHICLE_CODE_PATTERN.test(normalizeVehicleCode(value))

// Se lee con una expresión regular porque URLSearchParams no está completo en React Native.
const codeFromUrl = (value) => {
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return null

    const param = value.match(/[?&](?:codigo|code)=([^&#]*)/i)

    if (!param) return null

    try {
        return decodeURIComponent(param[1])
    } catch {
        return null
    }
}

// El QR del vehículo puede traer solo el código (BUS002) o un enlace de la app
// (voybus://viaje/vincular?codigo=BUS002). Devuelve el código, o null si el QR no es de un vehículo.
export const vehicleCodeFromQr = (data) => {
    const text = String(data ?? "").trim()

    if (isVehicleCode(text)) return normalizeVehicleCode(text)

    const fromUrl = codeFromUrl(text)

    return fromUrl && isVehicleCode(fromUrl) ? normalizeVehicleCode(fromUrl) : null
}

export const vehicleCodeError = (value) => {
    const code = normalizeVehicleCode(value)

    if (!code) return "Ingresa el código del vehículo."
    if (!VEHICLE_CODE_PATTERN.test(code)) return "El código solo tiene letras y números, sin espacios ni guiones."

    return null
}
