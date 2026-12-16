// Genera el tono de la alerta de parada del conductor (VEH-02) en assets/sounds/alerta-parada.wav.
// Uso: npm run sound (solo hace falta si se cambia el tono).
//
// Son dos notas cortas y ascendentes, distintas de los sonidos habituales del teléfono, para que
// el conductor reconozca el aviso sin mirar la pantalla. Se genera aquí para no depender de un
// archivo de audio de terceros.
const fs = require("fs")
const path = require("path")

const OUTPUT = path.join(__dirname, "..", "assets", "sounds", "alerta-parada.wav")
const SAMPLE_RATE = 22050
const VOLUME = 0.6

// Frecuencia (Hz) y duración (s) de cada nota, con una pausa breve entre ellas.
const notes = [
    { frequency: 880, duration: 0.16 },
    { frequency: 0, duration: 0.05 },
    { frequency: 1318.5, duration: 0.28 }
]

// Envolvente para que cada nota entre y salga suave, sin chasquidos.
const envelope = (time, duration) => {
    const attack = 0.01
    const release = duration * 0.6

    if (time < attack) return time / attack
    if (time > duration - release) return Math.max(0, (duration - time) / release)
    return 1
}

const samples = []

for (const { frequency, duration } of notes) {
    const count = Math.round(duration * SAMPLE_RATE)

    for (let index = 0; index < count; index += 1) {
        const time = index / SAMPLE_RATE
        // Se suma un armónico suave para que suene más claro en parlantes pequeños.
        const wave = frequency
            ? Math.sin(2 * Math.PI * frequency * time) * 0.8 + Math.sin(4 * Math.PI * frequency * time) * 0.2
            : 0
        samples.push(wave * envelope(time, duration) * VOLUME)
    }
}

// WAV PCM de 16 bits, mono.
const dataSize = samples.length * 2
const buffer = Buffer.alloc(44 + dataSize)

buffer.write("RIFF", 0)
buffer.writeUInt32LE(36 + dataSize, 4)
buffer.write("WAVE", 8)
buffer.write("fmt ", 12)
buffer.writeUInt32LE(16, 16)
buffer.writeUInt16LE(1, 20)
buffer.writeUInt16LE(1, 22)
buffer.writeUInt32LE(SAMPLE_RATE, 24)
buffer.writeUInt32LE(SAMPLE_RATE * 2, 28)
buffer.writeUInt16LE(2, 32)
buffer.writeUInt16LE(16, 34)
buffer.write("data", 36)
buffer.writeUInt32LE(dataSize, 40)

samples.forEach((sample, index) => {
    buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * 32767), 44 + index * 2)
})

fs.mkdirSync(path.dirname(OUTPUT), { recursive: true })
fs.writeFileSync(OUTPUT, buffer)
console.log(`Tono generado: ${path.relative(process.cwd(), OUTPUT)} (${(buffer.length / 1024).toFixed(1)} KB)`)
