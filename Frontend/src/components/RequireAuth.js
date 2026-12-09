import { Redirect, usePathname } from "expo-router"
import { Screen } from "./Screen"
import { ScreenHeader } from "./ScreenHeader"
import { EmptyState } from "./States"
import { useAuth } from "../context/AuthContext"

const restrictedSections = {
    passenger: {
        title: "Sección para pasajeros",
        description: "Esta sección está disponible solo para cuentas de pasajero."
    },
    driver: {
        title: "Sección para conductores",
        description: "Esta sección está disponible solo para cuentas de conductor."
    }
}

// Protege las pantallas de la cuenta: sin sesión lleva a iniciar sesión y vuelve después.
// Con passengerOnly o driverOnly, las cuentas de otro rol ven un aviso en vez del contenido.
// fallback es la pantalla a la que vuelve el botón del aviso.
export function RequireAuth({ passengerOnly = false, driverOnly = false, title, fallback = "/perfil", children }) {
    const { user, isPassenger, isDriver } = useAuth()
    const pathname = usePathname()

    if (!user) return <Redirect href={`/login?next=${encodeURIComponent(pathname)}`} />

    const restriction =
        passengerOnly && !isPassenger
            ? restrictedSections.passenger
            : driverOnly && !isDriver
                ? restrictedSections.driver
                : null

    if (restriction) {
        return (
            <Screen>
                <ScreenHeader title={title} fallback={fallback} />
                <EmptyState icon="lock-closed-outline" title={restriction.title} description={restriction.description} />
            </Screen>
        )
    }

    return children
}
