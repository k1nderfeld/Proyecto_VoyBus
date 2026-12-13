import { useEffect, useRef, useState } from "react"
import { Platform, StyleSheet, View } from "react-native"
import { router, useLocalSearchParams } from "expo-router"
import { AppText } from "../../components/AppText"
import { Button } from "../../components/Button"
import { Card } from "../../components/Card"
import { Fact } from "../../components/Fact"
import { QrScanner } from "../../components/QrScanner"
import { Screen } from "../../components/Screen"
import { ScreenHeader } from "../../components/ScreenHeader"
import { Segmented } from "../../components/Segmented"
import { EmptyState, Loader, Notice } from "../../components/States"
import { TextField } from "../../components/TextField"
import { TripVehicleCard } from "../../components/TripVehicleCard"
import { useAuth } from "../../context/AuthContext"
import { usePassengerTrip } from "../../context/PassengerTripContext"
import { useToast } from "../../context/ToastContext"
import { formatRelative, formatTime } from "../../lib/format"
import { VEHICLE_CODE_MAX_LENGTH, isVehicleCode, normalizeVehicleCode, vehicleCodeError, vehicleCodeFromQr } from "../../lib/passengerTrip"

const modes = [
    { value: "qr", label: "Escanear QR" },
    { value: "manual", label: "Ingresar código" }
]

const INVALID_QR_MESSAGE = "Este código QR no corresponde a un vehículo de VoyBus. Escanea el código que está dentro del bus."

// Vinculación con un vehículo (VIA-01). El pasajero, con cuenta o invitado, escanea el QR del vehículo
// o escribe su código, revisa el vehículo, la línea y el sentido, y confirma. Si ya está vinculado,
// primero debe terminar esa vinculación. Acepta ?codigo=BUS002 para abrirse desde el enlace de un QR.
export default function LinkVehicleScreen() {
    const { user } = useAuth()
    const trip = usePassengerTrip()
    const header = <ScreenHeader title="Vincularme a un vehículo" fallback="/" />

    if (!trip.enabled) {
        return (
            <Screen>
                {header}
                <EmptyState
                    icon="bus-outline"
                    title="Solo para pasajeros"
                    description={`La vinculación con un vehículo es para pasajeros. Ingresaste como ${user?.role === "driver" ? "conductor" : "administrador"}.`}
                />
            </Screen>
        )
    }

    if (trip.loading) {
        return (
            <Screen>
                {header}
                <Loader label="Revisando tu vinculación" />
            </Screen>
        )
    }

    return (
        <Screen>
            {header}
            <LinkVehicleContent />
        </Screen>
    )
}

function LinkVehicleContent() {
    const toast = useToast()
    const { codigo } = useLocalSearchParams()
    const { link, preview, linkVehicle, unlink } = usePassengerTrip()
    // Código recibido desde el enlace de un QR (voybus://viaje/vincular?codigo=BUS002).
    const linkedCode = typeof codigo === "string" && !link ? codigo : null
    const validLinkedCode = linkedCode && isVehicleCode(linkedCode) ? normalizeVehicleCode(linkedCode) : null

    const [mode, setMode] = useState(linkedCode || Platform.OS !== "web" ? "qr" : "manual")
    const [code, setCode] = useState("")
    const [fieldError, setFieldError] = useState(null)
    const [scanError, setScanError] = useState(linkedCode && !validLinkedCode ? INVALID_QR_MESSAGE : null)
    const [paused, setPaused] = useState(Boolean(linkedCode))
    const [checking, setChecking] = useState(Boolean(validLinkedCode))
    // Vehículo consultado, a la espera de que el pasajero confirme.
    const [candidate, setCandidate] = useState(null)
    const [linking, setLinking] = useState(false)
    const [unlinking, setUnlinking] = useState(false)
    const fromParam = useRef(false)

    const lookUp = async (value, method) => {
        setChecking(true)
        setFieldError(null)
        setScanError(null)

        try {
            const data = await preview(value)
            setCandidate({ code: data.vehicle.code, method, data })
        } catch (requestError) {
            // 404: el código no existe; 409: el vehículo no está haciendo un viaje. El backend indica el motivo.
            if (method === "manual") setFieldError(requestError.message)
            else setScanError(requestError.message)
        } finally {
            setChecking(false)
        }
    }

    // Al abrir la app desde el enlace de un QR se consulta el vehículo indicado.
    useEffect(() => {
        if (fromParam.current || !validLinkedCode) return
        fromParam.current = true

        preview(validLinkedCode)
            .then((data) => setCandidate({ code: data.vehicle.code, method: "qr", data }))
            .catch((requestError) => setScanError(requestError.message))
            .finally(() => setChecking(false))
    }, [validLinkedCode, preview])

    const handleScan = (data) => {
        setPaused(true)
        const scanned = vehicleCodeFromQr(data)

        if (!scanned) {
            setScanError(INVALID_QR_MESSAGE)
            return
        }

        lookUp(scanned, "qr")
    }

    const submitManual = () => {
        const error = vehicleCodeError(code)

        if (error) {
            setFieldError(error)
            return
        }

        lookUp(normalizeVehicleCode(code), "manual")
    }

    const scanAgain = () => {
        setScanError(null)
        setPaused(false)
    }

    const changeVehicle = () => {
        setCandidate(null)
        setScanError(null)
        setPaused(false)
    }

    const confirm = async () => {
        setLinking(true)

        try {
            const response = await linkVehicle(candidate.code, candidate.method)
            toast.success(response.message)
            router.replace("/viaje")
        } catch (requestError) {
            setLinking(false)
            setCandidate(null)
            if (candidate.method === "manual") setFieldError(requestError.message)
            else setScanError(requestError.message)
        }
    }

    const finishCurrent = async () => {
        setUnlinking(true)

        try {
            const response = await unlink()
            toast.success(response.message)
        } catch (requestError) {
            toast.error(requestError.message)
        } finally {
            setUnlinking(false)
        }
    }

    // Mientras se confirma, la vinculación nueva ya está activa: se mantiene la confirmación hasta salir.
    if (link && !linking) {
        return (
            <>
                <Intro title="Ya estás vinculado" description="Para cambiar de vehículo, primero termina tu vinculación actual." />
                <TripVehicleCard vehicle={link.trip.vehicle} line={link.trip.line} route={link.trip.route}>
                    <Fact icon="time-outline" label="Vinculado desde" value={formatTime(link.linkedAt)} />
                </TripVehicleCard>
                <Button title="Ver mi viaje" icon="navigate-outline" onPress={() => router.replace("/viaje")} />
                <Button
                    title="Terminar vinculación"
                    variant="secondary"
                    icon="log-out-outline"
                    onPress={finishCurrent}
                    loading={unlinking}
                />
            </>
        )
    }

    if (candidate) {
        const { data } = candidate

        return (
            <>
                <Intro title="Confirma tu vehículo" description="Revisa que sea el bus en que vas antes de vincularte." />
                <TripVehicleCard vehicle={data.vehicle} line={data.line} route={data.route}>
                    <Fact
                        icon="location-outline"
                        label="Última ubicación"
                        value={data.trip.lastPositionAt ? formatRelative(data.trip.lastPositionAt) : "Aún sin ubicación"}
                    />
                </TripVehicleCard>
                {data.line.notice && (
                    <Notice tone="warning" title="Aviso de la línea">
                        {data.line.notice}
                    </Notice>
                )}
                <Button title="Confirmar vinculación" icon="checkmark-circle-outline" onPress={confirm} loading={linking} />
                <Button title="No es mi vehículo" variant="secondary" onPress={changeVehicle} disabled={linking} />
            </>
        )
    }

    return (
        <>
            <Intro
                title="¿En qué bus vas?"
                description="Vincúlate al vehículo para elegir dónde bajarte y avisarle al conductor."
            />

            <Segmented
                options={modes}
                value={mode}
                onChange={(value) => {
                    setMode(value)
                    setScanError(null)
                    setFieldError(null)
                    setPaused(false)
                }}
                accessibilityLabel="Forma de vincularte"
            />

            {mode === "qr" ? (
                <>
                    {checking ? (
                        <Loader label="Buscando el vehículo" />
                    ) : scanError ? (
                        <>
                            <Notice tone="danger" title="No pudimos vincularte">
                                {scanError}
                            </Notice>
                            <Button title="Escanear otra vez" icon="scan-outline" onPress={scanAgain} />
                        </>
                    ) : (
                        <QrScanner onScanned={handleScan} paused={paused} onUseManual={() => setMode("manual")} />
                    )}
                    <AppText variant="caption" tone="muted" align="center">
                        ¿El código no se lee? Usa “Ingresar código” y escribe el código que aparece junto al QR.
                    </AppText>
                </>
            ) : (
                <Card>
                    <TextField
                        label="Código del vehículo"
                        value={code}
                        onChangeText={(value) => {
                            setCode(value.toUpperCase())
                            setFieldError(null)
                        }}
                        error={fieldError}
                        hint="Está escrito junto al código QR dentro del bus, por ejemplo BUS002."
                        icon="bus-outline"
                        placeholder="BUS002"
                        autoCapitalize="characters"
                        autoCorrect={false}
                        maxLength={VEHICLE_CODE_MAX_LENGTH}
                        returnKeyType="search"
                        onSubmitEditing={submitManual}
                        accessibilityLabel="Código del vehículo"
                    />
                    <Button title="Buscar vehículo" icon="search-outline" onPress={submitManual} loading={checking} />
                </Card>
            )}
        </>
    )
}

function Intro({ title, description }) {
    return (
        <View style={styles.intro}>
            <AppText variant="title" accessibilityRole="header">
                {title}
            </AppText>
            <AppText variant="caption" tone="muted">
                {description}
            </AppText>
        </View>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 4
    }
})
