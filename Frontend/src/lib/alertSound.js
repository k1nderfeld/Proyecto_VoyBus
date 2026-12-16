import { Platform, Vibration } from "react-native"
import { createAudioPlayer, setAudioModeAsync } from "expo-audio"

// Aviso sonoro y vibración de una nueva solicitud de parada (VEH-02).
// El tono se genera con "npm run sound" (scripts/generate-alert-sound.js).

const SOURCE = require("../../assets/sounds/alerta-parada.wav")
const VIBRATION_PATTERN = [0, 250, 120, 250]

let player = null
let audioModeReady = false

export const playStopAlert = async () => {
    // En la web la vibración no está disponible en todos los navegadores.
    if (Platform.OS !== "web") Vibration.vibrate(VIBRATION_PATTERN)

    try {
        // Suena aunque el teléfono esté en silencio y baja por un momento la radio u otro audio.
        if (!audioModeReady) {
            await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "duckOthers" })
            audioModeReady = true
        }

        player ??= createAudioPlayer(SOURCE)
        await player.seekTo(0)
        player.play()
    } catch {
        // Si el sonido falla (por ejemplo, el navegador bloquea la reproducción), queda el aviso visual.
    }
}

// Libera el reproductor al terminar el viaje.
export const releaseStopAlertSound = () => {
    player?.remove()
    player = null
}
