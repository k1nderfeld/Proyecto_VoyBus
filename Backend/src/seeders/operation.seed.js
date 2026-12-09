const { Op } = require("sequelize")
const { User, Line, Route, Vehicle, Shift, ShiftTrip, Trip } = require("../models")
const { demoAccounts } = require("../config/demo")

// Turnos del conductor demo (VEH-01). Mientras no exista la gestión de turnos del administrador (ADM-03),
// las asignaciones se cargan aquí. Los horarios se calculan desde el momento en que se ejecuta el seed:
// - Turno actual: comenzó hace unos 45 minutos e incluye el viaje en curso de BUS002 (línea 102, ida).
// - Turno de mañana: cuatro viajes de la línea 101.
// Es idempotente: solo crea un turno si el conductor no tiene otro en ese horario.

const DEMO_VEHICLE = "BUS002"
const TRIP_MINUTES = 50
const BREAK_MINUTES = 10

const currentShiftTrips = ["102-outbound", "102-inbound", "102-outbound", "102-inbound"]
const tomorrowShiftTrips = ["101-outbound", "101-inbound", "101-outbound", "101-inbound"]

const addMinutes = (date, minutes) => new Date(date.getTime() + minutes * 60000)

// Redondea hacia abajo a múltiplos de 5 minutos, para que los horarios se vean como una planificación real.
const roundDownToFiveMinutes = (date) => {
    const rounded = new Date(date)
    rounded.setMinutes(rounded.getMinutes() - (rounded.getMinutes() % 5), 0, 0)
    return rounded
}

const findRoutes = async () => {
    const routes = await Route.findAll({ include: [{ model: Line, as: "line" }] })
    return Object.fromEntries(routes.map((route) => [`${route.line.code}-${route.direction}`, route]))
}

// Crea el turno con sus viajes planificados: cada viaje dura TRIP_MINUTES y entre viajes hay BREAK_MINUTES.
const createShift = async ({ driver, vehicle, plannedStartAt, routeKeys, routesByKey }) => {
    const firstTripAt = addMinutes(plannedStartAt, BREAK_MINUTES)
    const plannedEndAt = addMinutes(firstTripAt, routeKeys.length * (TRIP_MINUTES + BREAK_MINUTES))

    const shift = await Shift.create({
        driverId: driver.id,
        vehicleId: vehicle.id,
        plannedStartAt,
        plannedEndAt
    })

    for (const [index, routeKey] of routeKeys.entries()) {
        const tripStartAt = addMinutes(firstTripAt, index * (TRIP_MINUTES + BREAK_MINUTES))

        await ShiftTrip.create({
            shiftId: shift.id,
            routeId: routesByKey[routeKey].id,
            position: index + 1,
            plannedStartAt: tripStartAt,
            plannedEndAt: addMinutes(tripStartAt, TRIP_MINUTES)
        })
    }

    return shift
}

const findShiftCovering = (driverId, date) =>
    Shift.findOne({
        where: {
            driverId,
            plannedStartAt: { [Op.lte]: date },
            plannedEndAt: { [Op.gte]: date }
        }
    })

// El viaje en curso del conductor demo lo crea history.seed.js sin turno. Se asocia al primer viaje
// planificado del turno actual que tenga el mismo recorrido y que aún no se haya iniciado.
const linkCurrentTrip = async (driver, shift) => {
    const trip = await Trip.findOne({
        where: { driverId: driver.id, status: "in_progress", shiftTripId: null }
    })

    if (!trip) return

    const plannedTrips = await ShiftTrip.findAll({
        where: { shiftId: shift.id, routeId: trip.routeId },
        include: [{ model: Trip, as: "trip" }],
        order: [["position", "ASC"]]
    })
    const available = plannedTrips.find((plannedTrip) => !plannedTrip.trip)

    if (available) {
        await trip.update({ shiftTripId: available.id })
    }
}

const seedOperation = async () => {
    const driverAccount = demoAccounts.find((account) => account.role === "driver")
    const driver = await User.findOne({ where: { email: driverAccount.email } })
    const vehicle = await Vehicle.findOne({ where: { code: DEMO_VEHICLE } })
    const routesByKey = await findRoutes()
    const now = new Date()
    let created = 0

    let currentShift = await findShiftCovering(driver.id, now)

    if (!currentShift) {
        currentShift = await createShift({
            driver,
            vehicle,
            plannedStartAt: roundDownToFiveMinutes(addMinutes(now, -45)),
            routeKeys: currentShiftTrips,
            routesByKey
        })
        created += 1
    }

    await linkCurrentTrip(driver, currentShift)

    const tomorrowStart = new Date(now)
    tomorrowStart.setDate(tomorrowStart.getDate() + 1)
    tomorrowStart.setHours(7, 0, 0, 0)

    if (!(await findShiftCovering(driver.id, addMinutes(tomorrowStart, 1)))) {
        await createShift({
            driver,
            vehicle,
            plannedStartAt: tomorrowStart,
            routeKeys: tomorrowShiftTrips,
            routesByKey
        })
        created += 1
    }

    console.log(
        `Turnos: ${created ? `${created} turno(s) creado(s)` : "turnos demo ya existentes"} ` +
        `para ${driver.email}.`
    )
}

module.exports = seedOperation
