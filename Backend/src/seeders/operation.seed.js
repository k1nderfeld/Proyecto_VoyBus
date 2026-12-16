const { Op } = require("sequelize")
const db = require("../config/database")
const {
    User,
    Line,
    Route,
    RouteStop,
    Stop,
    Vehicle,
    Shift,
    ShiftTrip,
    Trip,
    Incident,
    VehicleStatusLog,
    OperationSetting
} = require("../models")
const { demoAccounts } = require("../config/demo")
const { operationConfig } = require("../config/operation")

// Turnos del conductor demo (VEH-01, VEH-03). Mientras no exista la gestión de turnos del administrador
// (ADM-03), las asignaciones se cargan aquí. Los horarios se calculan desde el momento en que se ejecuta el seed:
// - Turno de ayer: finalizado, con inicio atrasado, un viaje con atraso, un viaje no realizado, término
//   anticipado y una incidencia. Sirve para revisar el cumplimiento y probar las justificaciones.
// - Turno actual: iniciado hace unos 40 minutos e incluye el viaje en curso de BUS002 (línea 102, ida).
// - Turno de mañana: cuatro viajes de la línea 101, todavía sin iniciar.
// Es idempotente: solo crea un turno si el conductor no tiene otro en ese horario.

const DEMO_VEHICLE = "BUS002"
const TRIP_MINUTES = 50
const BREAK_MINUTES = 10

const currentShiftTrips = ["102-outbound", "102-inbound", "102-outbound", "102-inbound"]
const tomorrowShiftTrips = ["101-outbound", "101-inbound", "101-outbound", "101-inbound"]
const pastShiftTrips = ["101-outbound", "101-inbound", "101-outbound", "101-inbound"]

// Turno de ayer: minutos de diferencia respecto de lo planificado. null = viaje no realizado.
const pastShiftActual = {
    startDelay: 12,
    tripDelays: [10, 2, 4, null],
    endDifference: -50,
    endVehicleStatus: "operational_with_notes",
    endVehicleNotes: "Ruido en el freno trasero al detenerse.",
    incident: {
        category: "route",
        description: "Desvío por trabajos en la calzada entre Hospital Regional y Parque Brasil.",
        tripIndex: 1
    }
}

const addMinutes = (date, minutes) => new Date(new Date(date).getTime() + minutes * 60000)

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
const createShift = async ({ driver, vehicle, plannedStartAt, routeKeys, routesByKey }, transaction) => {
    const firstTripAt = addMinutes(plannedStartAt, BREAK_MINUTES)
    const plannedEndAt = addMinutes(firstTripAt, routeKeys.length * (TRIP_MINUTES + BREAK_MINUTES))

    const shift = await Shift.create({
        driverId: driver.id,
        vehicleId: vehicle.id,
        plannedStartAt,
        plannedEndAt
    }, { transaction })

    const plannedTrips = []

    for (const [index, routeKey] of routeKeys.entries()) {
        const tripStartAt = addMinutes(firstTripAt, index * (TRIP_MINUTES + BREAK_MINUTES))

        plannedTrips.push(await ShiftTrip.create({
            shiftId: shift.id,
            routeId: routesByKey[routeKey].id,
            position: index + 1,
            plannedStartAt: tripStartAt,
            plannedEndAt: addMinutes(tripStartAt, TRIP_MINUTES)
        }, { transaction }))
    }

    return { shift, plannedTrips }
}

const findShiftCovering = (driverId, date) =>
    Shift.findOne({
        where: {
            driverId,
            plannedStartAt: { [Op.lte]: date },
            plannedEndAt: { [Op.gte]: date }
        }
    })

// La fecha del informe en la bitácora es la del turno, no la del momento en que se ejecuta el seed.
const logVehicleStatus = (values, reportedAt, transaction) =>
    VehicleStatusLog.create({ ...values, createdAt: reportedAt }, { transaction })

const seedToleranceSetting = async () => {
    const [setting] = await OperationSetting.findOrCreate({
        where: { key: OperationSetting.KEYS.delayToleranceMinutes },
        defaults: { value: String(operationConfig.defaultDelayToleranceMinutes) }
    })

    return setting.value
}

// Viajes realizados del turno de ayer, con su ubicación final en el último paradero del recorrido.
const createPastTrip = async ({ plannedTrip, driver, vehicle, delay }, transaction) => {
    const routeStops = await RouteStop.findAll({
        where: { routeId: plannedTrip.routeId },
        include: [{ model: Stop, as: "stop" }],
        order: [["position", "ASC"]],
        transaction
    })
    const lastStop = routeStops[routeStops.length - 1]
    const startedAt = addMinutes(plannedTrip.plannedStartAt, delay)
    const endedAt = addMinutes(startedAt, TRIP_MINUTES - 5)

    return Trip.create({
        routeId: plannedTrip.routeId,
        vehicleId: vehicle.id,
        driverId: driver.id,
        shiftTripId: plannedTrip.id,
        status: "finished",
        startedAt,
        endedAt,
        lastLatitude: lastStop.stop.latitude,
        lastLongitude: lastStop.stop.longitude,
        lastPositionAt: endedAt,
        lastStopPosition: lastStop.position - 1
    }, { transaction })
}

const seedPastShift = async ({ driver, vehicle, routesByKey, now }) => {
    const plannedStartAt = new Date(now)
    plannedStartAt.setDate(plannedStartAt.getDate() - 1)
    plannedStartAt.setHours(6, 0, 0, 0)

    if (await findShiftCovering(driver.id, addMinutes(plannedStartAt, 1))) return false

    await db.transaction(async (transaction) => {
        const { shift, plannedTrips } = await createShift({
            driver,
            vehicle,
            plannedStartAt,
            routeKeys: pastShiftTrips,
            routesByKey
        }, transaction)
        const actualStartAt = addMinutes(shift.plannedStartAt, pastShiftActual.startDelay)
        const actualEndAt = addMinutes(shift.plannedEndAt, pastShiftActual.endDifference)
        const trips = []

        for (const [index, plannedTrip] of plannedTrips.entries()) {
            const delay = pastShiftActual.tripDelays[index]
            trips.push(delay == null ? null : await createPastTrip({ plannedTrip, driver, vehicle, delay }, transaction))
        }

        await shift.update({
            status: "finished",
            actualStartAt,
            actualEndAt,
            startVehicleStatus: "operational",
            endVehicleStatus: pastShiftActual.endVehicleStatus,
            endVehicleNotes: pastShiftActual.endVehicleNotes
        }, { transaction })

        const incidentTrip = trips[pastShiftActual.incident.tripIndex]

        await Incident.create({
            shiftId: shift.id,
            tripId: incidentTrip.id,
            vehicleId: vehicle.id,
            driverId: driver.id,
            category: pastShiftActual.incident.category,
            description: pastShiftActual.incident.description,
            reportedAt: addMinutes(incidentTrip.startedAt, 20)
        }, { transaction })

        await logVehicleStatus({
            vehicleId: vehicle.id,
            status: "operational",
            previousStatus: "operational",
            source: "shift_start",
            reportedById: driver.id,
            shiftId: shift.id
        }, actualStartAt, transaction)

        // Se informa en la bitácora, pero el vehículo actual queda operativo para que la demo pueda continuar.
        await logVehicleStatus({
            vehicleId: vehicle.id,
            status: pastShiftActual.endVehicleStatus,
            previousStatus: "operational",
            notes: pastShiftActual.endVehicleNotes,
            source: "shift_end",
            reportedById: driver.id,
            shiftId: shift.id
        }, actualEndAt, transaction)
    })

    return true
}

// Un turno con viajes iniciados debe estar en curso (desde VEH-03 los viajes exigen iniciar el turno).
// Corrige también las bases cargadas antes, cuando el turno actual se creaba sin iniciar.
const ensureCurrentShiftStarted = async (shift, driver, vehicle) => {
    if (shift.status !== "planned") return

    const startedTrip = await Trip.findOne({
        include: [{ model: ShiftTrip, as: "shiftTrip", required: true, where: { shiftId: shift.id } }],
        order: [["startedAt", "ASC"]]
    })

    if (!startedTrip) return

    const onTime = addMinutes(shift.plannedStartAt, 3)
    const actualStartAt = startedTrip.startedAt < onTime ? startedTrip.startedAt : onTime

    await db.transaction(async (transaction) => {
        await shift.update({
            status: "in_progress",
            actualStartAt,
            startVehicleStatus: "operational"
        }, { transaction })

        await logVehicleStatus({
            vehicleId: vehicle.id,
            status: "operational",
            previousStatus: vehicle.status,
            source: "shift_start",
            reportedById: driver.id,
            shiftId: shift.id
        }, actualStartAt, transaction)
    })
}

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

    if (!available) return

    // En bases cargadas hace tiempo el viaje demo comenzó días atrás: se ajusta su inicio al del turno
    // para que el cumplimiento no muestre diferencias sin sentido.
    const values = { shiftTripId: available.id }

    if (trip.startedAt < shift.plannedStartAt) {
        const plannedStart = addMinutes(available.plannedStartAt, 2)
        values.startedAt = plannedStart < new Date() ? plannedStart : new Date()
    }

    await trip.update(values)
}

const seedOperation = async () => {
    const driverAccount = demoAccounts.find((account) => account.role === "driver")
    const driver = await User.findOne({ where: { email: driverAccount.email } })
    const vehicle = await Vehicle.findOne({ where: { code: DEMO_VEHICLE } })
    const routesByKey = await findRoutes()
    const now = new Date()
    let created = 0

    const toleranceMinutes = await seedToleranceSetting()

    if (await seedPastShift({ driver, vehicle, routesByKey, now })) created += 1

    let currentShift = await findShiftCovering(driver.id, now)

    if (!currentShift) {
        currentShift = (await createShift({
            driver,
            vehicle,
            plannedStartAt: roundDownToFiveMinutes(addMinutes(now, -45)),
            routeKeys: currentShiftTrips,
            routesByKey
        })).shift
        created += 1
    }

    await linkCurrentTrip(driver, currentShift)
    await ensureCurrentShiftStarted(currentShift, driver, vehicle)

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
        `para ${driver.email}. Tolerancia de atraso: ${toleranceMinutes} minutos.`
    )
}

module.exports = seedOperation
