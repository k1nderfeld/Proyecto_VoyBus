import { StyleSheet, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { useTheme } from "../context/ThemeContext"
import { STOP_REQUEST_STEPS } from "../lib/passengerTrip"

// Etapas del aviso enviado al conductor (VIA-03): Enviada, Próxima y Cerrada. Las etapas alcanzadas
// quedan marcadas. Una solicitud cerrada sin pasar por "Próxima" (por ejemplo, cancelada) la deja sin marcar.
export function StopRequestStatus({ request }) {
    const { colors } = useTheme()
    const reached = (step) =>
        step === request.status ||
        step === "sent" ||
        (step === "next" && request.status === "closed" && request.closeReason === "stop_passed")
    const reachedSteps = STOP_REQUEST_STEPS.map((step) => reached(step.status))

    return (
        <View
            style={styles.row}
            accessible
            accessibilityLabel={`Estado de la solicitud: ${request.statusLabel}`}
        >
            {STOP_REQUEST_STEPS.map((step, index) => {
                const done = reachedSteps[index]
                // Un tramo se marca solo si se alcanzaron las dos etapas que une.
                const leftDone = index > 0 && reachedSteps[index - 1] && done
                const rightDone = index < STOP_REQUEST_STEPS.length - 1 && done && reachedSteps[index + 1]
                const current = step.status === request.status
                const color = current
                    ? request.status === "closed"
                        ? colors.muted
                        : request.status === "next"
                            ? colors.warning
                            : colors.primary
                    : done
                        ? colors.primary
                        : colors.borderStrong

                return (
                    <View key={step.status} style={styles.step}>
                        <View style={styles.track}>
                            <View
                                style={[
                                    styles.line,
                                    { backgroundColor: index === 0 ? "transparent" : leftDone ? colors.primary : colors.borderStrong }
                                ]}
                            />
                            <View
                                style={[
                                    styles.dot,
                                    { borderColor: color, backgroundColor: done ? color : colors.surface }
                                ]}
                            >
                                {done && <Ionicons name={step.icon} size={13} color="#FFFFFF" />}
                            </View>
                            <View
                                style={[
                                    styles.line,
                                    {
                                        backgroundColor:
                                            index === STOP_REQUEST_STEPS.length - 1
                                                ? "transparent"
                                                : rightDone
                                                    ? colors.primary
                                                    : colors.borderStrong
                                    }
                                ]}
                            />
                        </View>
                        <AppText
                            variant="caption"
                            weight={current ? "bold" : undefined}
                            tone={current ? "default" : "muted"}
                            align="center"
                        >
                            {step.label}
                        </AppText>
                    </View>
                )
            })}
        </View>
    )
}

const styles = StyleSheet.create({
    row: {
        flexDirection: "row"
    },
    step: {
        flex: 1,
        alignItems: "center",
        gap: 4
    },
    track: {
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "stretch"
    },
    line: {
        flex: 1,
        height: 3
    },
    dot: {
        width: 24,
        height: 24,
        borderRadius: 12,
        borderWidth: 3,
        alignItems: "center",
        justifyContent: "center"
    }
})
