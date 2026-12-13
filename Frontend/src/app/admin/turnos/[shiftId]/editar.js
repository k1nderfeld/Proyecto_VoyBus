import { useMemo } from "react"
import { StyleSheet, View } from "react-native"
import { router, useLocalSearchParams } from "expo-router"
import { AppText } from "../../../../components/AppText"
import { RequireAuth } from "../../../../components/RequireAuth"
import { Screen } from "../../../../components/Screen"
import { ScreenHeader } from "../../../../components/ScreenHeader"
import { ShiftForm } from "../../../../components/ShiftForm"
import { EmptyState, ErrorState, Loader } from "../../../../components/States"
import { useApiData } from "../../../../hooks/useApiData"
import { api } from "../../../../api/client"
import { formatLongDate } from "../../../../lib/format"
import { shiftToValues } from "../../../../lib/shifts"

// Edición de un turno que aún no comienza (ADM-03). Solo se envían los datos que cambiaron, y el
// conductor recibe un aviso con lo que se modificó (NTF-02).
export default function EditShiftScreen() {
    return (
        <RequireAuth adminOnly title="Editar turno" fallback="/admin/turnos">
            <EditShiftContent />
        </RequireAuth>
    )
}

function EditShiftContent() {
    const { shiftId } = useLocalSearchParams()
    const fallback = `/admin/turnos/${shiftId}`
    const shift = useApiData(
        ({ signal }) => api.get(`/admin/shifts/${shiftId}`, { signal }).then((response) => response.data),
        [shiftId]
    )
    const data = shift.data
    const initialValues = useMemo(() => (data ? shiftToValues(data) : null), [data])
    const goBack = () => (router.canGoBack() ? router.back() : router.replace(fallback))

    return (
        <Screen>
            <ScreenHeader title="Editar turno" fallback={fallback} />
            {shift.loading && !data && <Loader label="Cargando el turno" />}
            {shift.error && <ErrorState message={shift.error} onRetry={shift.reload} />}
            {data && !data.editable && (
                <EmptyState
                    icon="lock-closed-outline"
                    title="Este turno ya no se puede modificar"
                    description="Solo se pueden modificar turnos que aún no comienzan."
                    actionLabel="Volver al turno"
                    onAction={goBack}
                />
            )}
            {data?.editable && (
                <>
                    <View style={styles.intro}>
                        <AppText variant="overline" tone="primary">
                            {formatLongDate(data.plannedStartAt)}
                        </AppText>
                        <AppText variant="title" accessibilityRole="header">
                            {`Turno de ${data.driver?.name ?? "conductor"}`}
                        </AppText>
                        <AppText variant="caption" tone="muted">
                            El conductor recibirá un aviso con los cambios.
                        </AppText>
                    </View>
                    <ShiftForm
                        key={data.id}
                        shift={data}
                        initialValues={initialValues}
                        onSubmit={(changes) => api.patch(`/admin/shifts/${shiftId}`, changes)}
                        onSaved={goBack}
                    />
                </>
            )}
        </Screen>
    )
}

const styles = StyleSheet.create({
    intro: {
        gap: 4
    }
})
