const bcrypt = require("bcryptjs")
const db = require("../config/database")
const { User, Line, Stop, Route, Vehicle, Trip, TripLink, StopRequest } = require("../models")
// Cuentas demo (RNF-04): definidas en config/demo.js. La contraseña se cambia con SEED_DEMO_PASSWORD.
const { demoAccounts, demoPassword } = require("../config/demo")

const vehicles = [
    { code: "BUS001", plate: "ABCD12", capacity: 40 },
    { code: "BUS002", plate: "EFGH34", capacity: 40 },
    { code: "BUS003", plate: "IJKL56", capacity: 40 },
    { code: "BUS004", plate: "MNOP78", capacity: 40 },
    { code: "BUS005", plate: "QRST90", capacity: 40 },
    { code: "BUS006", plate: "UVWX12", capacity: 40 },
    { code: "BUS007", plate: "YZAB34", capacity: 40 },
    { code: "BUS008", plate: "CDEF56", capacity: 40 },
    { code: "BUS009", plate: "GHIJ78", capacity: 40 },
    { code: "BUS010", plate: "KLMN90", capacity: 40 }
]

// Conductores de la flota, sin botón en el login. Usan la misma contraseña de las cuentas demo.
// Un conductor no puede tener dos viajes en curso (VEH-01), por eso cada viaje activo tiene el suyo.
// Identificador de conductor (ADM-02) del conductor demo. Los de la flota siguen la numeración de su correo.
const DEMO_DRIVER_CODE = "CON-002"

const fleetDrivers = [
    { email: "conductor01@voybus.cl", name: "Carlos Rojas", driverCode: "CON-001" },
    { email: "conductor03@voybus.cl", name: "Marcela Soto", driverCode: "CON-003" },
    { email: "conductor04@voybus.cl", name: "Jorge Muñoz", driverCode: "CON-004" },
    { email: "conductor05@voybus.cl", name: "Patricia Díaz", driverCode: "CON-005" },
    { email: "conductor06@voybus.cl", name: "Luis Contreras", driverCode: "CON-006" },
    { email: "conductor07@voybus.cl", name: "Andrea Silva", driverCode: "CON-007" },
    { email: "conductor08@voybus.cl", name: "Ricardo Morales", driverCode: "CON-008" },
    { email: "conductor09@voybus.cl", name: "Camila Torres", driverCode: "CON-009" },
    { email: "conductor10@voybus.cl", name: "Héctor Fuentes", driverCode: "CON-010" }
]

// "driver" es el correo del conductor. El conductor demo maneja BUS002, el viaje en que va el pasajero demo.
const activeTrips = [
    { line: "101", direction: "outbound", vehicle: "BUS001", stop: "PA004", minutesAgo: 2, driver: "conductor01@voybus.cl" },
    { line: "102", direction: "outbound", vehicle: "BUS002", stop: "PA009", minutesAgo: 1, driver: "conductor@voybus.cl" },
    { line: "101", direction: "outbound", vehicle: "BUS003", stop: "PA006", minutesAgo: 3, driver: "conductor03@voybus.cl" },
    { line: "101", direction: "inbound", vehicle: "BUS004", stop: "PA007", minutesAgo: 4, driver: "conductor04@voybus.cl" },
    { line: "101", direction: "inbound", vehicle: "BUS005", stop: "PA002", minutesAgo: 6, driver: "conductor05@voybus.cl" },
    { line: "102", direction: "outbound", vehicle: "BUS006", stop: "PA008", minutesAgo: 2, driver: "conductor06@voybus.cl" },
    { line: "102", direction: "inbound", vehicle: "BUS007", stop: "PA010", minutesAgo: 5, driver: "conductor07@voybus.cl" },
    { line: "102", direction: "outbound", vehicle: "BUS008", stop: "PA003", minutesAgo: 1, driver: "conductor08@voybus.cl" },
    { line: "101", direction: "inbound", vehicle: "BUS009", stop: "PA005", minutesAgo: 3, driver: "conductor09@voybus.cl" },
    { line: "102", direction: "inbound", vehicle: "BUS010", stop: "PA001", minutesAgo: 4, driver: "conductor10@voybus.cl" }
]

// Viajes pasados del pasajero demo. "requests" se aplican en orden (la última es la vigente del registro).
const pastTrips = [
    { daysAgo: 2, hour: 8, line: "101", direction: "outbound", vehicle: "BUS001", method: "qr", endReason: "trip_ended",
        requests: [{ stop: "PA005", closeReason: "stop_passed" }] },
    { daysAgo: 5, hour: 18, line: "102", direction: "outbound", vehicle: "BUS002", method: "qr", endReason: "trip_ended",
        requests: [{ stop: "PA003", closeReason: "cancelled" }, { stop: "PA008", closeReason: "trip_ended" }] },
    { daysAgo: 9, hour: 13, line: "101", direction: "inbound", vehicle: "BUS001", method: "manual", endReason: "unlinked",
        requests: [] },
    { daysAgo: 15, hour: 7, line: "103", direction: "outbound", vehicle: "BUS003", method: "qr", endReason: "trip_ended",
        requests: [{ stop: "PA003", closeReason: "stop_passed" }] },
    { daysAgo: 20, hour: 19, line: "102", direction: "inbound", vehicle: "BUS002", method: "manual", endReason: "unlinked",
        requests: [{ stop: "PA001", closeReason: "unlinked" }] },
    { daysAgo: 30, hour: 9, line: "101", direction: "outbound", vehicle: "BUS001", method: "qr", endReason: "trip_ended",
        requests: [{ stop: "PA006", closeReason: "stop_passed" }] }
]

const at = (daysAgo, hour, minutes = 0) => {
    const date = new Date()
    date.setDate(date.getDate() - daysAgo)
    date.setHours(hour, minutes, 0, 0)
    return date
}

const addMinutes = (date, minutes) => new Date(date.getTime() + minutes * 60000)

// findOrCreate no modifica cuentas existentes; así las bases creadas antes de ADM-02 también reciben el identificador.
const ensureDriverCode = async (user, driverCode) => {
    if (!user.driverCode) await user.update({ driverCode })
}

const seedUsers = async () => {
    const passwordHash = await bcrypt.hash(demoPassword(), 12)
    const users = {}

    for (const { key, name, email, role } of demoAccounts) {
        const [user] = await User.findOrCreate({
            where: { email },
            defaults: { name, email, role, password: passwordHash, acceptedTermsAt: new Date() }
        })
        if (role === "driver") await ensureDriverCode(user, DEMO_DRIVER_CODE)
        users[key] = user
    }

    users.fleetDrivers = []

    for (const { email, name, driverCode } of fleetDrivers) {
        const [user] = await User.findOrCreate({
            where: { email },
            defaults: { name, email, role: "driver", driverCode, password: passwordHash, acceptedTermsAt: new Date() }
        })
        await ensureDriverCode(user, driverCode)
        users.fleetDrivers.push(user)
    }

    return users
}

// Los recorridos los crea network.seed.js; aquí solo se buscan por "línea-sentido" (por ejemplo "101-outbound").
const findRoutes = async () => {
    const routes = await Route.findAll({ include: [{ model: Line, as: "line" }] })
    return Object.fromEntries(routes.map((route) => [`${route.line.code}-${route.direction}`, route]))
}

const seedVehicles = async () => {
    const vehiclesByCode = {}

    for (const vehicle of vehicles) {
        const [record] = await Vehicle.findOrCreate({ where: { code: vehicle.code }, defaults: vehicle })
        vehiclesByCode[vehicle.code] = record
    }

    return vehiclesByCode
}

const seedPassengerTrips = async ({ passenger, driver }, routesByKey, vehiclesByCode) => {
    const stopsByCode = Object.fromEntries((await Stop.findAll()).map((stop) => [stop.code, stop]))

    await db.transaction(async (transaction) => {
        for (const definition of pastTrips) {
            const startedAt = at(definition.daysAgo, definition.hour)
            const linkedAt = addMinutes(startedAt, 5)
            const linkEndedAt = addMinutes(startedAt, 35)
            const tripEndedAt = definition.endReason === "trip_ended" ? linkEndedAt : addMinutes(startedAt, 50)

            const trip = await Trip.create({
                routeId: routesByKey[`${definition.line}-${definition.direction}`].id,
                vehicleId: vehiclesByCode[definition.vehicle].id,
                driverId: driver.id,
                status: "finished",
                startedAt,
                endedAt: tripEndedAt
            }, { transaction })

            const link = await TripLink.create({
                tripId: trip.id,
                userId: passenger.id,
                method: definition.method,
                linkedAt,
                endedAt: linkEndedAt,
                endReason: definition.endReason
            }, { transaction })

            for (const [index, request] of definition.requests.entries()) {
                const requestedAt = addMinutes(linkedAt, 3 + index * 6)
                await StopRequest.create({
                    tripLinkId: link.id,
                    stopId: stopsByCode[request.stop].id,
                    status: "closed",
                    closeReason: request.closeReason,
                    requestedAt,
                    closedAt: request.closeReason === "trip_ended" || request.closeReason === "unlinked"
                        ? linkEndedAt
                        : addMinutes(requestedAt, 5)
                }, { transaction })
            }
        }

        // Viaje en curso: no aparece en el historial porque la vinculación sigue activa.
        const currentTrip = await Trip.create({
            routeId: routesByKey["102-outbound"].id,
            vehicleId: vehiclesByCode.BUS002.id,
            driverId: driver.id,
            startedAt: addMinutes(new Date(), -20)
        }, { transaction })

        const currentLink = await TripLink.create({
            tripId: currentTrip.id,
            userId: passenger.id,
            method: "qr",
            linkedAt: addMinutes(new Date(), -10)
        }, { transaction })

        await StopRequest.create({
            tripLinkId: currentLink.id,
            stopId: stopsByCode.PA010.id,
            requestedAt: addMinutes(new Date(), -8)
        }, { transaction })
    })
}

const seedActiveTrips = async ({ driver, fleetDrivers: fleet }, routesByKey, vehiclesByCode) => {
    const stopsByCode = Object.fromEntries((await Stop.findAll()).map((stop) => [stop.code, stop]))
    const driversByEmail = Object.fromEntries([driver, ...fleet].map((user) => [user.email, user]))

    for (const definition of activeTrips) {
        const stop = stopsByCode[definition.stop]
        const lastPositionAt = addMinutes(new Date(), -definition.minutesAgo)
        const vehicleId = vehiclesByCode[definition.vehicle].id
        const values = {
            routeId: routesByKey[`${definition.line}-${definition.direction}`].id,
            vehicleId,
            driverId: driversByEmail[definition.driver].id,
            status: "in_progress",
            startedAt: addMinutes(lastPositionAt, -30),
            lastLatitude: stop.latitude,
            lastLongitude: stop.longitude,
            lastPositionAt
        }

        const [trip, created] = await Trip.findOrCreate({
            where: { vehicleId, status: "in_progress" },
            defaults: values
        })

        // Al repetir el seed se reubica el vehículo en su paradero inicial. También se corrige el conductor
        // de las bases cargadas antes, cuando los diez viajes eran del conductor demo.
        if (!created) {
            await trip.update({
                driverId: values.driverId,
                lastLatitude: values.lastLatitude,
                lastLongitude: values.lastLongitude,
                lastPositionAt: values.lastPositionAt,
                lastStopPosition: 0
            })
        }
    }
}

const seedHistory = async () => {
    const users = await seedUsers()
    const routesByKey = await findRoutes()
    const vehiclesByCode = await seedVehicles()

    // Solo se cargan viajes la primera vez, para no duplicar el historial al repetir el seed.
    const existingLinks = await TripLink.count({ where: { userId: users.passenger.id } })

    if (!existingLinks) {
        await seedPassengerTrips(users, routesByKey, vehiclesByCode)
    }

    await seedActiveTrips(users, routesByKey, vehiclesByCode)

    console.log(
        `Viajes: ${vehicles.length} vehículos, ${activeTrips.length} con viaje activo y ` +
        `${existingLinks ? "historial demo ya existente" : `${pastTrips.length} viajes de historial creados`}.`
    )
    console.log(`Cuentas demo: ${demoAccounts.map((account) => account.email).join(", ")}.`)
    console.log(`Conductores de la flota: ${fleetDrivers.map((account) => account.email).join(", ")}.`)
}

module.exports = seedHistory
