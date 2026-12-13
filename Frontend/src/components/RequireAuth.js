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
    },
    admin: {
        title: "Sección para administradores",
        description: "Esta sección está disponible solo para cuentas de administrador."
    }
}

// Protege las pantallas de la cuenta: sin sesión lleva a iniciar sesión y vuelve después.
// Con passengerOnly, driverOnly o adminOnly, las cuentas de otro rol ven un aviso en vez del contenido.
// fallback es la pantalla a la que vuelve el botón del aviso.
export function RequireAuth({
    passengerOnly = false,
    driverOnly = false,
    adminOnly = false,
    title,
    fallback = "/perfil",
    children
}) {
    const { user, isPassenger, isDriver, isAdmin } = useAuth()
    const pathname = usePathname()

    if (!user) return <Redirect href={`/login?next=${encodeURIComponent(pathname)}`} />

    let restriction = null
    if (passengerOnly && !isPassenger) restriction = restrictedSections.passenger
    else if (driverOnly && !isDriver) restriction = restrictedSections.driver
    else if (adminOnly && !isAdmin) restriction = restrictedSections.admin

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
