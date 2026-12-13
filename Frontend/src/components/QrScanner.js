import { useEffect, useRef } from "react"
import { Linking, StyleSheet, View } from "react-native"
import { CameraView, useCameraPermissions } from "expo-camera"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { Button } from "./Button"
import { Card } from "./Card"
import { Loader } from "./States"
import { useTheme } from "../context/ThemeContext"

// Lector de códigos QR con la cámara (VIA-01). Pide el permiso de forma explícita y, si se rechaza,
// explica cómo habilitarlo y ofrece la alternativa del código manual (RNF-12, RNF-14).
export function QrScanner({ onScanned, paused = false, onUseManual }) {
    const { colors, radius } = useTheme()
    const [permission, requestPermission] = useCameraPermissions()
    // La cámara informa el mismo código muchas veces por segundo: se atiende solo la primera lectura.
    // Quien la usa pausa el lector mientras procesa el código, y lo reanuda si hay que leer otro.
    const handled = useRef(false)

    useEffect(() => {
        if (!paused) handled.current = false
    }, [paused])

    if (!permission) return <Loader label="Revisando el permiso de la cámara" />

    if (!permission.granted) {
        const blocked = !permission.canAskAgain

        return (
            <Card>
                <View style={styles.permission}>
                    <View style={[styles.iconCircle, { backgroundColor: colors.primarySoft }]}>
                        <Ionicons name="camera-outline" size={26} color={colors.primary} />
                    </View>
                    <AppText variant="subtitle" align="center">
                        Permite el uso de la cámara
                    </AppText>
                    <AppText tone="muted" align="center">
                        {blocked
                            ? "Rechazaste el permiso. Habilítalo en la configuración del teléfono para escanear el código QR del vehículo."
                            : "VoyBus usa la cámara solo para leer el código QR que está dentro del vehículo."}
                    </AppText>
                </View>
                <Button
                    title={blocked ? "Abrir configuración" : "Permitir cámara"}
                    icon={blocked ? "settings-outline" : "camera-outline"}
                    onPress={blocked ? () => Linking.openSettings() : requestPermission}
                />
                {onUseManual && <Button title="Ingresar el código a mano" variant="ghost" onPress={onUseManual} />}
            </Card>
        )
    }

    const handleScan = ({ data }) => {
        if (paused || handled.current) return
        handled.current = true
        onScanned(data)
    }

    return (
        <View style={[styles.frame, { borderRadius: radius.lg, backgroundColor: colors.text }]}>
            <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={paused ? undefined : handleScan}
                accessibilityLabel="Cámara para escanear el código QR del vehículo"
            />
            <View style={styles.overlay} pointerEvents="none">
                <View style={[styles.target, { borderColor: colors.onPrimary, borderRadius: radius.md }]} />
                <AppText variant="caption" weight="semibold" align="center" style={{ color: colors.onPrimary }}>
                    Apunta al código QR que está dentro del vehículo
                </AppText>
            </View>
        </View>
    )
}

const styles = StyleSheet.create({
    permission: {
        alignItems: "center",
        gap: 8
    },
    iconCircle: {
        width: 56,
        height: 56,
        borderRadius: 28,
        alignItems: "center",
        justifyContent: "center"
    },
    frame: {
        width: "100%",
        aspectRatio: 1,
        maxHeight: 420,
        overflow: "hidden"
    },
    overlay: {
        ...StyleSheet.absoluteFillObject,
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
        padding: 24,
        backgroundColor: "rgba(0, 0, 0, 0.25)"
    },
    target: {
        width: "62%",
        aspectRatio: 1,
        borderWidth: 3
    }
})
