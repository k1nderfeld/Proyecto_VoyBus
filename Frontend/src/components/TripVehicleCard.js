import { StyleSheet, View } from "react-native"
import { AppText } from "./AppText"
import { Card } from "./Card"
import { Fact } from "./Fact"
import { LineBadge } from "./LineBadge"

// Vehículo en que viaja el pasajero, con su línea y sentido (VIA-01). Se usa para confirmar la
// vinculación y en la pantalla del viaje; children agrega datos al final de la tarjeta.
export function TripVehicleCard({ vehicle, line, route, children }) {
    return (
        <Card>
            <View style={styles.header}>
                <LineBadge code={line.code} color={line.color} size="lg" />
                <View style={styles.flex}>
                    <AppText variant="subtitle">{line.name}</AppText>
                    <AppText variant="caption" tone="muted">
                        {route.directionLabel} · {route.name}
                    </AppText>
                </View>
            </View>
            <Fact icon="bus-outline" label="Vehículo" value={`${vehicle.code} · Patente ${vehicle.plate}`} />
            <Fact icon="swap-horizontal-outline" label="Sentido" value={route.directionLabel} />
            {children}
        </Card>
    )
}

const styles = StyleSheet.create({
    header: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12
    },
    flex: {
        flex: 1,
        gap: 2
    }
})
