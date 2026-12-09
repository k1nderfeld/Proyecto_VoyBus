const { complianceLabels, operationConfig } = require("../config/operation")

// Cumplimiento de un turno (VEH-03): compara los horarios planificados con los reales usando el margen
// de tolerancia del administrador. Solo lee los datos: las horas registradas no se modifican.

const MINUTE_MS = 60000

// Diferencia en minutos entre la hora planificada y la real. Positiva si la real es posterior.
const differenceMinutes = (planned, actual) =>
    Math.round((new Date(actual) - new Date(planned)) / MINUTE_MS)

const isPastTolerance = (planned, toleranceMinutes, now) =>
    now - new Date(planned) > toleranceMinutes * MINUTE_MS

// Pasado este punto ya no se pueden iniciar los viajes del turno (mismo margen que usa VEH-01).
const shiftClosedAt = (shift) =>
    new Date(new Date(shift.plannedEndAt).getTime() + operationConfig.shiftTripWindowMinutes * MINUTE_MS)

const withLabel = (group, status, extra = {}) => ({
    status,
    statusLabel: complianceLabels[group][status],
    ...extra
})

// Estados que el conductor puede justificar: un inicio con atraso o un turno que no inició,
// y un término anticipado.
const JUSTIFIABLE = {
    start: ["late", "missed"],
    end: ["early"]
}

const canJustify = (type, status) => JUSTIFIABLE[type].includes(status)

const startCompliance = (shift, toleranceMinutes, now) => {
    const base = {
        plannedAt: shift.plannedStartAt,
        actualAt: shift.actualStartAt ?? null,
        justification: shift.startJustification ?? null,
        justifiedAt: shift.startJustifiedAt ?? null
    }
    let status = "pending"
    let minutes = null

    if (shift.actualStartAt) {
        minutes = differenceMinutes(shift.plannedStartAt, shift.actualStartAt)
        status = minutes > toleranceMinutes ? "late" : "on_time"
    } else if (isPastTolerance(shift.plannedStartAt, toleranceMinutes, now)) {
        minutes = differenceMinutes(shift.plannedStartAt, now)
        status = now > shiftClosedAt(shift) ? "missed" : "overdue"
    }

    return withLabel("start", status, {
        ...base,
        differenceMinutes: minutes,
        canJustify: canJustify("start", status)
    })
}

const endCompliance = (shift, toleranceMinutes) => {
    const base = {
        plannedAt: shift.plannedEndAt,
        actualAt: shift.actualEndAt ?? null,
        justification: shift.endJustification ?? null,
        justifiedAt: shift.endJustifiedAt ?? null
    }

    if (!shift.actualEndAt) {
        return withLabel("end", "pending", { ...base, differenceMinutes: null, canJustify: false })
    }

    const minutes = differenceMinutes(shift.plannedEndAt, shift.actualEndAt)
    let status = "on_time"

    if (minutes < -toleranceMinutes) status = "early"
    else if (minutes > toleranceMinutes) status = "late"

    return withLabel("end", status, {
        ...base,
        differenceMinutes: minutes,
        canJustify: canJustify("end", status)
    })
}

// Un viaje planificado sin viaje real queda "no realizado" cuando el turno terminó o ya no se puede iniciar.
const tripCompliance = (shift, plannedTrip, toleranceMinutes, now) => {
    const { trip } = plannedTrip

    if (trip) {
        const minutes = differenceMinutes(plannedTrip.plannedStartAt, trip.startedAt)
        return withLabel("trip", minutes > toleranceMinutes ? "late" : "on_time", { differenceMinutes: minutes })
    }

    if (shift.status === "finished" || now > shiftClosedAt(shift)) {
        return withLabel("trip", "not_performed", { differenceMinutes: null })
    }

    if (isPastTolerance(plannedTrip.plannedStartAt, toleranceMinutes, now)) {
        return withLabel("trip", "overdue", {
            differenceMinutes: differenceMinutes(plannedTrip.plannedStartAt, now)
        })
    }

    return withLabel("trip", "pending", { differenceMinutes: null })
}

// "plannedTrips" debe incluir el viaje real de cada uno (asociación "trip").
const buildShiftCompliance = (shift, plannedTrips, toleranceMinutes, now = new Date()) => {
    const trips = new Map(plannedTrips.map((plannedTrip) => [
        plannedTrip.id,
        tripCompliance(shift, plannedTrip, toleranceMinutes, now)
    ]))
    const tripStatuses = [...trips.values()].map((item) => item.status)

    return {
        toleranceMinutes,
        start: startCompliance(shift, toleranceMinutes, now),
        end: endCompliance(shift, toleranceMinutes),
        trips,
        summary: {
            plannedTrips: plannedTrips.length,
            performedTrips: tripStatuses.filter((status) => status === "on_time" || status === "late").length,
            lateTrips: tripStatuses.filter((status) => status === "late").length,
            notPerformedTrips: tripStatuses.filter((status) => status === "not_performed").length
        }
    }
}

module.exports = {
    buildShiftCompliance
}
