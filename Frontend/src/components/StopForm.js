import { useState } from "react"
import { StyleSheet, View } from "react-native"
import * as Location from "expo-location"
import { AppText } from "./AppText"
import { Button } from "./Button"
import { Card } from "./Card"
import { NetworkMap } from "./NetworkMap"
import { TextField } from "./TextField"
import { useTheme } from "../context/ThemeContext"
import { useToast } from "../context/ToastContext"
import { useApiData } from "../hooks/useApiData"
import { api } from "../api/client"
import { changedFields, formErrorsFrom } from "../lib/admin"
import { ANTOFAGASTA_REGION } from "../lib/geo"
import {
    normalizeNetworkCode,
    parseCoordinate,
    validateCode,
    validateCoordinate,
    validateName
} from "../lib/network"

const SELECTED_ID = "paradero"

const coordinateText = (value) => (value == null ? "" : String(value))

// Datos de un paradero (ADM-01): código, nombre y ubicación. La ubicación se escribe, se toca en el mapa o
// se toma del teléfono; el mapa muestra los demás paraderos como referencia. stop: paradero a editar, o
// nada para crear uno. onSubmit recibe los datos a enviar (en una edición, solo los que cambiaron).
export function StopForm({ stop, onSubmit, onSaved }) {
    const { colors } = useTheme()
    const toast = useToast()
    const editing = Boolean(stop)
    const original = editing
        ? {
            code: stop.code,
            name: stop.name,
            latitude: coordinateText(stop.latitude),
            longitude: coordinateText(stop.longitude)
        }
        : { code: "", name: "", latitude: "", longitude: "" }
    const [form, setForm] = useState(original)
    const [errors, setErrors] = useState({})
    const [saving, setSaving] = useState(false)
    const [locating, setLocating] = useState(false)

    const others = useApiData(
        ({ signal }) => api.get("/admin/stops?limit=50", { signal }).then((response) => response.data.items),
        []
    )

    const update = (field) => (value) => setForm((current) => ({ ...current, [field]: value }))

    const latitude = parseCoordinate(form.latitude)
    const longitude = parseCoordinate(form.longitude)
    const located = !validateCoordinate(form.latitude, 90, "") && !validateCoordinate(form.longitude, 180, "")

    const values = {
        code: normalizeNetworkCode(form.code),
        name: form.name.trim(),
        latitude: form.latitude.trim().replace(",", "."),
        longitude: form.longitude.trim().replace(",", ".")
    }
    const changes = editing ? changedFields(values, original) : values
    const hasChanges = !editing || Object.keys(changes).length > 0

    const place = ({ latitude: lat, longitude: lng }) => {
        setForm((current) => ({ ...current, latitude: String(lat), longitude: String(lng) }))
        setErrors((current) => ({ ...current, latitude: undefined, longitude: undefined }))
    }

    const useMyLocation = async () => {
        setLocating(true)

        try {
            const { status } = await Location.requestForegroundPermissionsAsync()

            if (status !== "granted") {
                toast.error("Permite el acceso a la ubicación para usar la posición del teléfono.")
                return
            }

            const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
            place({
                latitude: Math.round(position.coords.latitude * 1000000) / 1000000,
                longitude: Math.round(position.coords.longitude * 1000000) / 1000000
            })
        } catch {
            toast.error("No pudimos obtener tu ubicación. Revisa que el GPS esté activado.")
        } finally {
            setLocating(false)
        }
    }

    const submit = async () => {
        const nextErrors = {
            code: validateCode(values.code),
            name: validateName(values.name),
            latitude: validateCoordinate(form.latitude, 90, "La latitud"),
            longitude: validateCoordinate(form.longitude, 180, "La longitud")
        }

        if (Object.values(nextErrors).some(Boolean)) {
            setErrors(nextErrors)
            toast.error("Revisa los datos del paradero.")
            return
        }

        const payload = { ...changes }
        if (payload.latitude !== undefined) payload.latitude = latitude
        if (payload.longitude !== undefined) payload.longitude = longitude

        setSaving(true)
        setErrors({})

        try {
            const response = await onSubmit(payload)
            toast.success(response.message)
            onSaved?.(response.data)
        } catch (requestError) {
            setErrors(formErrorsFrom(requestError))
            toast.error(requestError.message)
        } finally {
            setSaving(false)
        }
    }

    const markers = [
        ...(others.data ?? [])
            .filter((item) => item.id !== stop?.id)
            .map((item) => ({
                id: item.id,
                latitude: item.latitude,
                longitude: item.longitude,
                title: `${item.name} (${item.code})`,
                color: colors.muted
            })),
        ...(located
            ? [{
                id: SELECTED_ID,
                latitude,
                longitude,
                title: values.name || "Nuevo paradero",
                color: colors.primary
            }]
            : [])
    ]

    return (
        <View style={styles.form}>
            <TextField
                label="Código"
                icon="pricetag-outline"
                placeholder="Por ejemplo: PA014"
                hint="Se muestra al pasajero junto al nombre. No se puede repetir."
                value={form.code}
                onChangeText={update("code")}
                error={errors.code}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={10}
            />
            <TextField
                label="Nombre"
                icon="location-outline"
                placeholder="Por ejemplo: Plaza Sotomayor"
                value={form.name}
                onChangeText={update("name")}
                error={errors.name}
                maxLength={80}
            />

            <Card>
                <AppText variant="subtitle">Ubicación</AppText>
                <AppText variant="caption" tone="muted">
                    Toca el mapa donde está el paradero, usa la ubicación del teléfono o escribe las coordenadas.
                </AppText>
                <NetworkMap
                    style={styles.map}
                    markers={markers}
                    selectedId={located ? SELECTED_ID : null}
                    onMapPress={place}
                    initialRegion={
                        editing
                            ? { latitude: stop.latitude, longitude: stop.longitude, latitudeDelta: 0.02, longitudeDelta: 0.02 }
                            : ANTOFAGASTA_REGION
                    }
                />
                <Button
                    title="Usar mi ubicación"
                    icon="locate-outline"
                    variant="secondary"
                    size="sm"
                    loading={locating}
                    onPress={useMyLocation}
                />
                <View style={styles.row}>
                    <TextField
                        style={styles.flex}
                        label="Latitud"
                        placeholder="-23.65000"
                        value={form.latitude}
                        onChangeText={update("latitude")}
                        error={errors.latitude}
                        keyboardType="numbers-and-punctuation"
                        autoCorrect={false}
                    />
                    <TextField
                        style={styles.flex}
                        label="Longitud"
                        placeholder="-70.40000"
                        value={form.longitude}
                        onChangeText={update("longitude")}
                        error={errors.longitude}
                        keyboardType="numbers-and-punctuation"
                        autoCorrect={false}
                    />
                </View>
            </Card>

            <Button
                title={editing ? "Guardar cambios" : "Crear paradero"}
                icon={editing ? "save-outline" : "add"}
                onPress={submit}
                loading={saving}
                disabled={!hasChanges}
            />
        </View>
    )
}

const styles = StyleSheet.create({
    form: {
        gap: 16
    },
    map: {
        height: 260
    },
    row: {
        flexDirection: "row",
        gap: 12
    },
    flex: {
        flex: 1
    }
})
