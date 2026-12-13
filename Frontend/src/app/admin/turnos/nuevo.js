import { StyleSheet, View } from "react-native"
import { router, useLocalSearchParams } from "expo-router"
import { AppText } from "../../../components/AppText"
import { RequireAuth } from "../../../components/RequireAuth"
import { Screen } from "../../../components/Screen"
import { ScreenHeader } from "../../../components/ScreenHeader"
import { ShiftForm } from "../../../components/ShiftForm"
import { api } from "../../../api/client"
import { todayISO } from "../../../lib/format"
import { DATE_PATTERN, emptyShiftValues } from "../../../lib/shifts"

// Creación de un turno (ADM-03). La fecha parte con el día que se estaba viendo en la lista. Al crearlo,
// el turno aparece en la vista del conductor y este recibe un aviso (NTF-02).
export default function NewShiftScreen() {
    return (
        <RequireAuth adminOnly title="Crear turno" fallback="/admin/turnos">
            <NewShiftContent />
        </RequireAuth>
    )
}

function NewShiftContent() {
    const { fecha } = useLocalSearchParams()
    const date = DATE_PATTERN.test(fecha ?? "") && fecha >= todayISO() ? fecha : todayISO()

    return (
        <Screen>
            <ScreenHeader title="Crear turno" fallback="/admin/turnos" />
            <View style={styles.intro}>
                <AppText variant="title" accessibilityRole="header">
                    Nuevo turno
                </AppText>
                <AppText variant="caption" tone="muted">
                    Define el conductor, el vehículo, el horario y los viajes que realizará. El conductor lo verá en su
                    pestaña Turno.
                </AppText>
            </View>
            <ShiftForm
                initialValues={emptyShiftValues(date)}
                onSubmit={(values) => api.post("/admin/shifts", values)}
                onSaved={(shift) => router.replace(`/admin/turnos/${shift.id}`)}
            />
        </Screen>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 4
    }
})
