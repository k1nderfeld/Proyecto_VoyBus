import { useState } from "react"
import { StyleSheet } from "react-native"
import { Button } from "./Button"
import { useToast } from "../context/ToastContext"
import { api } from "../api/client"

// Revisión de una incidencia por el administrador (ADM-02): la marca como resuelta o la vuelve a abrir.
// onChanged recibe la incidencia actualizada.
export function IncidentReviewButton({ incident, onChanged }) {
    const toast = useToast()
    const [saving, setSaving] = useState(false)
    const open = incident.status === "open"
    const title = open ? "Marcar como resuelta" : "Volver a abrir"

    const change = async () => {
        setSaving(true)

        try {
            const response = await api.patch(`/admin/incidents/${incident.id}`, { status: open ? "resolved" : "open" })
            toast.success(response.message)
            onChanged?.(response.data)
        } catch (requestError) {
            toast.error(requestError.message)
        } finally {
            setSaving(false)
        }
    }

    return (
        <Button
            title={title}
            icon={open ? "checkmark-done-outline" : "refresh"}
            variant={open ? "secondary" : "ghost"}
            size="sm"
            onPress={change}
            loading={saving}
            accessibilityLabel={`${title} la incidencia de ${incident.vehicle.code}`}
            style={styles.button}
        />
    )
}

const styles = StyleSheet.create({
    button: {
        alignSelf: "flex-start"
    }
})
