const bcrypt = require("bcryptjs")
const { Op } = require("sequelize")
const db = require("../config/database")
const { User, Session, Vehicle, VehicleStatusLog, Incident, Shift, Trip, Route, Line } = require("../models")
const HttpError = require("../utils/HttpError")
const vehicleStatusService = require("./vehicleStatus.services")
const incidentsService = require("./incidents.services")
const { paginationOffset, buildPagination } = require("../utils/pagination")
const { vehicleStatusLabels, vehicleStatusSourceLabels } = require("../config/operation")

const driverStatusLabels = {
    pending: "Pendiente de verificación",
    active: "Habilitado",
    disabled: "Deshabilitado"
}

const DRIVER_REPORT_SOURCES = ["shift_start", "shift_end", "incident"]
const RECENT_LIMIT = 10

const definedValues = (changes) =>
    Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined))

const normalizeDriverCode = (value) => String(value).trim().toUpperCase()

const normalizeVehicleCode = (value) => String(value).trim().toUpperCase()

const normalizePlate = (value) => String(value).replace(/[\s.-]/g, "").toUpperCase()

const likeTerm = (search) => {
    const term = String(search ?? "").trim()
    return term ? `%${term}%` : null
}

const countBy = (rows, key) => new Map(rows.map((row) => [row[key], Number(row.get("total"))]))

const reportedByInclude = { model: User, as: "reportedBy", attributes: ["id", "name", "role"], paranoid: false }

class AdminFleetService {
    async listDrivers({ search, status, page, limit }) {
        const term = likeTerm(search)
        const where = { role: "driver" }

        if (status) where.status = status

        if (term) {
            where[Op.or] = [
                { name: { [Op.like]: term } },
                { driverCode: { [Op.like]: term } },
                { email: { [Op.like]: term } },
                { phone: { [Op.like]: term } }
            ]
        }

        const { rows, count } = await User.findAndCountAll({
            where,
            order: [["name", "ASC"], ["id", "ASC"]],
            limit,
            offset: paginationOffset({ page, limit })
        })

        const openIncidents = await this.countOpenIncidents("driverId", rows.map((driver) => driver.id))

        return {
            items: rows.map((driver) => ({
                ...this.formatDriver(driver),
                openIncidents: openIncidents.get(driver.id) || 0
            })),
            pagination: buildPagination({ page, limit }, count),
            search: term ? String(search).trim() : null
        }
    }

    async getDriver(driverId) {
        const driver = await this.findDriver(driverId)

        const [currentShift, currentTrip, incidents, openIncidents] = await Promise.all([
            Shift.findOne({
                where: { driverId: driver.id, status: "in_progress" },
                include: [{ model: Vehicle, as: "vehicle" }]
            }),
            Trip.findOne({
                where: { driverId: driver.id, status: "in_progress" },
                include: [
                    { model: Vehicle, as: "vehicle" },
                    { model: Route, as: "route", include: [{ model: Line, as: "line" }] }
                ]
            }),
            Incident.findAll({
                where: { driverId: driver.id },
                include: this.incidentInclude(),
                order: [["reportedAt", "DESC"], ["id", "DESC"]],
                limit: RECENT_LIMIT
            }),
            Incident.count({ where: { driverId: driver.id, status: "open" } })
        ])

        return {
            ...this.formatDriver(driver),
            openIncidents,
            currentShift: currentShift
                ? {
                    id: currentShift.id,
                    plannedStartAt: currentShift.plannedStartAt,
                    plannedEndAt: currentShift.plannedEndAt,
                    actualStartAt: currentShift.actualStartAt,
                    vehicle: this.formatVehicleSummary(currentShift.vehicle)
                }
                : null,
            currentTrip: currentTrip
                ? {
                    id: currentTrip.id,
                    startedAt: currentTrip.startedAt,
                    vehicle: this.formatVehicleSummary(currentTrip.vehicle),
                    line: currentTrip.route?.line
                        ? { id: currentTrip.route.line.id, code: currentTrip.route.line.code, name: currentTrip.route.line.name }
                        : null,
                    route: currentTrip.route
                        ? { id: currentTrip.route.id, name: currentTrip.route.name, direction: currentTrip.route.direction }
                        : null
                }
                : null,
            recentIncidents: incidents.map((incident) => this.formatIncident(incident))
        }
    }

    async createDriver({ name, driverCode, email, phone, password, status }) {
        const values = {
            name: String(name).trim(),
            driverCode: normalizeDriverCode(driverCode),
            email: email || null,
            phone: phone || null
        }

        await this.assertDriverDataAvailable(values)

        const driver = await User.create({
            ...values,
            password: await bcrypt.hash(password, 12),
            role: "driver",
            status: status || "active",
            acceptedTermsAt: new Date()
        })

        return this.getDriver(driver.id)
    }

    async updateDriver(driverId, changes) {
        const driver = await this.findDriver(driverId)
        const values = definedValues(changes)

        if (values.name !== undefined) values.name = String(values.name).trim()
        if (values.driverCode !== undefined) values.driverCode = normalizeDriverCode(values.driverCode)
        if (values.email === "") values.email = null
        if (values.phone === "") values.phone = null

        const nextEmail = values.email !== undefined ? values.email : driver.email
        const nextPhone = values.phone !== undefined ? values.phone : driver.phone

        if (!nextEmail && !nextPhone) {
            throw new HttpError(400, "El conductor debe tener al menos un correo electrónico o un teléfono.")
        }

        await this.assertDriverDataAvailable(values, driver.id)

        const { status, ...data } = values

        await db.transaction(async (transaction) => {
            if (Object.keys(data).length) await driver.update(data, { transaction })
            if (status) await this.applyDriverStatus(driver, status, transaction)
        })

        return this.getDriver(driver.id)
    }

    async setDriverStatus(driverId, status) {
        const driver = await this.findDriver(driverId)

        await db.transaction((transaction) => this.applyDriverStatus(driver, status, transaction))

        return this.getDriver(driver.id)
    }

    async applyDriverStatus(driver, status, transaction) {
        if (driver.status === status) return

        if (status === "disabled") {
            const [currentShift, currentTrip] = await Promise.all([
                Shift.findOne({ where: { driverId: driver.id, status: "in_progress" }, transaction }),
                Trip.findOne({ where: { driverId: driver.id, status: "in_progress" }, transaction })
            ])

            if (currentShift || currentTrip) {
                throw new HttpError(409, "No puedes deshabilitar a un conductor con un turno o viaje en curso.")
            }

            await Session.update(
                { revokedAt: new Date() },
                { where: { userId: driver.id, revokedAt: null }, transaction }
            )
        }

        await driver.update({ status, failedLoginAttempts: 0, lockedUntil: null }, { transaction })
    }

    async listVehicles({ search, status, enabled, page, limit }) {
        const term = likeTerm(search)
        const where = {}

        if (status) where.status = status
        if (enabled !== undefined) where.enabled = enabled

        if (term) {
            where[Op.or] = [
                { code: { [Op.like]: term } },
                { plate: { [Op.like]: normalizePlate(term) } }
            ]
        }

        const { rows, count } = await Vehicle.findAndCountAll({
            where,
            order: [["code", "ASC"], ["id", "ASC"]],
            limit,
            offset: paginationOffset({ page, limit })
        })

        const vehicleIds = rows.map((vehicle) => vehicle.id)
        const [openIncidents, activeTrips] = await Promise.all([
            this.countOpenIncidents("vehicleId", vehicleIds),
            vehicleIds.length
                ? Trip.findAll({ attributes: ["vehicleId"], where: { vehicleId: vehicleIds, status: "in_progress" } })
                : []
        ])
        const vehiclesInTrip = new Set(activeTrips.map((trip) => trip.vehicleId))

        return {
            items: rows.map((vehicle) => ({
                ...this.formatVehicle(vehicle),
                openIncidents: openIncidents.get(vehicle.id) || 0,
                inTrip: vehiclesInTrip.has(vehicle.id)
            })),
            pagination: buildPagination({ page, limit }, count),
            search: term ? String(search).trim() : null
        }
    }

    async getVehicle(vehicleId) {
        const vehicle = await this.findVehicle(vehicleId)

        const [statusLogs, openIncidents, currentTrip] = await Promise.all([
            VehicleStatusLog.findAll({
                where: { vehicleId: vehicle.id },
                include: [reportedByInclude],
                order: [["createdAt", "DESC"], ["id", "DESC"]],
                limit: RECENT_LIMIT
            }),
            Incident.findAll({
                where: { vehicleId: vehicle.id, status: "open" },
                include: this.incidentInclude(),
                order: [["reportedAt", "DESC"], ["id", "DESC"]]
            }),
            Trip.findOne({
                where: { vehicleId: vehicle.id, status: "in_progress" },
                include: [
                    { model: User, as: "driver", attributes: ["id", "name", "driverCode"], paranoid: false },
                    { model: Route, as: "route", include: [{ model: Line, as: "line" }] }
                ]
            })
        ])

        return {
            ...this.formatVehicle(vehicle),
            currentTrip: currentTrip
                ? {
                    id: currentTrip.id,
                    startedAt: currentTrip.startedAt,
                    driver: currentTrip.driver
                        ? { id: currentTrip.driver.id, name: currentTrip.driver.name, driverCode: currentTrip.driver.driverCode }
                        : null,
                    line: currentTrip.route?.line
                        ? { id: currentTrip.route.line.id, code: currentTrip.route.line.code, name: currentTrip.route.line.name }
                        : null,
                    route: currentTrip.route
                        ? { id: currentTrip.route.id, name: currentTrip.route.name, direction: currentTrip.route.direction }
                        : null
                }
                : null,
            openIncidents: openIncidents.map((incident) => this.formatIncident(incident)),
            recentStatusChanges: statusLogs.map((log) => this.formatStatusLog(log))
        }
    }

    async createVehicle({ code, plate, capacity, status, enabled }, adminId) {
        const values = {
            code: normalizeVehicleCode(code),
            plate: normalizePlate(plate),
            capacity
        }

        await this.assertVehicleDataAvailable(values)

        const vehicle = await db.transaction(async (transaction) => {
            const created = await Vehicle.create({
                ...values,
                status: status || "operational",
                enabled: enabled !== undefined ? enabled : true
            }, { transaction })

            await VehicleStatusLog.create({
                vehicleId: created.id,
                status: created.status,
                previousStatus: null,
                notes: "Registro del vehículo.",
                source: "admin",
                reportedById: adminId
            }, { transaction })

            return created
        })

        return this.getVehicle(vehicle.id)
    }

    async updateVehicle(vehicleId, changes) {
        const vehicle = await this.findVehicle(vehicleId)
        const values = definedValues(changes)

        if (values.code !== undefined) values.code = normalizeVehicleCode(values.code)
        if (values.plate !== undefined) values.plate = normalizePlate(values.plate)

        await this.assertVehicleDataAvailable(values, vehicle.id)

        if (values.enabled === false && vehicle.enabled) {
            await this.assertVehicleCanBeDisabled(vehicle)
        }

        if (Object.keys(values).length) await vehicle.update(values)

        return this.getVehicle(vehicle.id)
    }

    async setVehicleEnabled(vehicleId, enabled) {
        const vehicle = await this.findVehicle(vehicleId)

        if (vehicle.enabled !== enabled) {
            if (!enabled) await this.assertVehicleCanBeDisabled(vehicle)
            await vehicle.update({ enabled })
        }

        return this.getVehicle(vehicle.id)
    }

    async updateVehicleStatus(vehicleId, { status, reason }, adminId) {
        const vehicle = await this.findVehicle(vehicleId)

        if (vehicle.status === status) {
            const label = (vehicleStatusLabels[status] ?? status).toLowerCase()
            throw new HttpError(409, `El vehículo ${vehicle.code} ya está ${label}.`)
        }

        await db.transaction((transaction) =>
            vehicleStatusService.record(vehicle, {
                status,
                notes: reason,
                source: "admin",
                reportedById: adminId
            }, transaction)
        )

        return this.getVehicle(vehicle.id)
    }

    async listVehicleStatusHistory(vehicleId, { source, page, limit }) {
        const vehicle = await this.findVehicle(vehicleId)
        const where = { vehicleId: vehicle.id }

        if (source) where.source = source

        const { rows, count } = await VehicleStatusLog.findAndCountAll({
            where,
            include: [reportedByInclude],
            order: [["createdAt", "DESC"], ["id", "DESC"]],
            limit,
            offset: paginationOffset({ page, limit })
        })

        return {
            vehicle: this.formatVehicleSummary(vehicle),
            items: rows.map((log) => this.formatStatusLog(log)),
            pagination: buildPagination({ page, limit }, count)
        }
    }

    async listObservations({ vehicleId, driverId, page, limit }) {
        const where = {
            source: DRIVER_REPORT_SOURCES,
            notes: { [Op.ne]: null }
        }

        if (vehicleId) where.vehicleId = vehicleId
        if (driverId) where.reportedById = driverId

        const { rows, count } = await VehicleStatusLog.findAndCountAll({
            where,
            include: [reportedByInclude, { model: Vehicle, as: "vehicle", required: true }],
            order: [["createdAt", "DESC"], ["id", "DESC"]],
            limit,
            offset: paginationOffset({ page, limit })
        })

        return {
            items: rows.map((log) => ({
                ...this.formatStatusLog(log),
                shiftId: log.shiftId,
                incidentId: log.incidentId,
                vehicle: this.formatVehicleSummary(log.vehicle)
            })),
            pagination: buildPagination({ page, limit }, count)
        }
    }

    async listIncidents({ vehicleId, driverId, category, status, page, limit }) {
        const where = {}

        if (vehicleId) where.vehicleId = vehicleId
        if (driverId) where.driverId = driverId
        if (category) where.category = category
        if (status) where.status = status

        const { rows, count } = await Incident.findAndCountAll({
            where,
            include: this.incidentInclude(),
            order: [["reportedAt", "DESC"], ["id", "DESC"]],
            limit,
            offset: paginationOffset({ page, limit }),
            distinct: true
        })

        return {
            items: rows.map((incident) => this.formatIncident(incident)),
            pagination: buildPagination({ page, limit }, count)
        }
    }

    async updateIncidentStatus(incidentId, status) {
        const incident = await Incident.findByPk(incidentId)

        if (!incident) {
            throw new HttpError(404, "No encontramos esa incidencia.")
        }

        if (incident.status !== status) {
            await incident.update({
                status,
                resolvedAt: status === "resolved" ? new Date() : null
            })
        }

        const updated = await Incident.findByPk(incident.id, { include: this.incidentInclude() })

        return this.formatIncident(updated)
    }

    async findDriver(driverId) {
        const driver = await User.findOne({ where: { id: driverId, role: "driver" } })

        if (!driver) {
            throw new HttpError(404, "No encontramos ese conductor.")
        }

        return driver
    }

    async findVehicle(vehicleId) {
        const vehicle = await Vehicle.findByPk(vehicleId)

        if (!vehicle) {
            throw new HttpError(404, "No encontramos ese vehículo.")
        }

        return vehicle
    }

    async assertDriverDataAvailable({ driverCode, email, phone }, excludeId = null) {
        const excludeWhere = excludeId ? { id: { [Op.ne]: excludeId } } : {}
        const checks = [
            [driverCode, "driverCode", "Ya existe un conductor con ese identificador."],
            [email, "email", "Ya existe una cuenta con ese correo electrónico."],
            [phone, "phone", "Ya existe una cuenta con ese teléfono."]
        ]

        for (const [value, field, message] of checks) {
            if (!value) continue

            const existing = await User.findOne({
                where: { [field]: value, ...excludeWhere },
                paranoid: false
            })

            if (existing) throw new HttpError(409, message, { field })
        }
    }

    async assertVehicleDataAvailable({ code, plate }, excludeId = null) {
        const excludeWhere = excludeId ? { id: { [Op.ne]: excludeId } } : {}

        if (code && await Vehicle.findOne({ where: { code, ...excludeWhere } })) {
            throw new HttpError(409, "Ya existe un vehículo con ese identificador.", { field: "code" })
        }

        if (plate && await Vehicle.findOne({ where: { plate, ...excludeWhere } })) {
            throw new HttpError(409, "Ya existe un vehículo con esa patente.", { field: "plate" })
        }
    }

    async assertVehicleCanBeDisabled(vehicle) {
        const [currentTrip, currentShift] = await Promise.all([
            Trip.findOne({ where: { vehicleId: vehicle.id, status: "in_progress" } }),
            Shift.findOne({ where: { vehicleId: vehicle.id, status: "in_progress" } })
        ])

        if (currentTrip || currentShift) {
            throw new HttpError(409, `No puedes deshabilitar el vehículo ${vehicle.code} mientras tenga un turno o viaje en curso.`)
        }
    }

    async countOpenIncidents(field, ids) {
        if (!ids.length) return new Map()

        const rows = await Incident.findAll({
            attributes: [field, [db.fn("COUNT", db.col("id")), "total"]],
            where: { [field]: ids, status: "open" },
            group: [field]
        })

        return countBy(rows, field)
    }

    incidentInclude() {
        return [
            { model: Vehicle, as: "vehicle", required: true },
            { model: User, as: "driver", attributes: ["id", "name", "driverCode"], paranoid: false },
            {
                model: Trip,
                as: "trip",
                include: [{ model: Route, as: "route", include: [{ model: Line, as: "line" }] }]
            }
        ]
    }

    formatDriver(driver) {
        return {
            id: driver.id,
            name: driver.name,
            driverCode: driver.driverCode,
            email: driver.email,
            phone: driver.phone,
            status: driver.status,
            statusLabel: driverStatusLabels[driver.status] ?? driver.status,
            createdAt: driver.createdAt,
            updatedAt: driver.updatedAt
        }
    }

    formatVehicle(vehicle) {
        return {
            id: vehicle.id,
            code: vehicle.code,
            plate: vehicle.plate,
            capacity: vehicle.capacity,
            status: vehicle.status,
            statusLabel: vehicleStatusLabels[vehicle.status] ?? vehicle.status,
            enabled: vehicle.enabled,
            createdAt: vehicle.createdAt,
            updatedAt: vehicle.updatedAt
        }
    }

    formatVehicleSummary(vehicle) {
        if (!vehicle) return null

        return {
            id: vehicle.id,
            code: vehicle.code,
            plate: vehicle.plate
        }
    }

    formatStatusLog(log) {
        return {
            ...vehicleStatusService.formatLog(log),
            previousStatusLabel: log.previousStatus
                ? vehicleStatusLabels[log.previousStatus] ?? log.previousStatus
                : null,
            sourceLabel: vehicleStatusSourceLabels[log.source] ?? log.source,
            reportedBy: log.reportedBy
                ? { id: log.reportedBy.id, name: log.reportedBy.name, role: log.reportedBy.role }
                : null
        }
    }

    formatIncident(incident) {
        return {
            ...incidentsService.formatIncident(incident),
            driver: incident.driver
                ? { id: incident.driver.id, name: incident.driver.name, driverCode: incident.driver.driverCode }
                : null
        }
    }
}

module.exports = new AdminFleetService()
