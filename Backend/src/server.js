const express = require("express")
const morgan = require("morgan")
const cors = require("cors")
require("dotenv").config({ quiet: true })

const db = require("./config/database")
const uploadsConfig = require("./config/uploads")
const syncDatabase = require("./utils/syncDatabase")
const { notFound, errorHandler } = require("./middlewares/errorHandler")
require("./models")

class Server {
    constructor() {
        this.app = express()
        this.port = process.env.PORT || 3000
        this.paths = {
            auth: "/api/auth",
            users: "/api/users",
            lines: "/api/lines",
            stops: "/api/stops",
            vehicles: "/api/vehicles",
            trips: "/api/trips",
            driver: "/api/driver",
<<<<<<< HEAD
            admin: "/api/admin"
=======
            admin: "/api/admin",
            notifications: "/api/notifications",
            driverNotifications: "/api/driver/notifications",
            adminNotifications: "/api/admin/notifications"
>>>>>>> origin/Develop
        }

        this.middlewares()
        this.routes()
        this.errorHandling()
    }

    middlewares() {
        this.app.use(morgan("dev"))
        this.app.use(cors())
        this.app.use(express.json())
        this.app.use(uploadsConfig.publicPath, express.static(uploadsConfig.uploadsDir))
    }

    routes() {
        this.app.use(this.paths.auth, require("./routes/auth.routes"))
        this.app.use(this.paths.users, require("./routes/user.routes"))
        this.app.use(this.paths.lines, require("./routes/lines.routes"))
        this.app.use(this.paths.stops, require("./routes/stops.routes"))
        this.app.use(this.paths.vehicles, require("./routes/vehicles.routes"))
        this.app.use(this.paths.trips, require("./routes/trips.routes"))
        this.app.use(this.paths.driverNotifications, require("./routes/driverNotifications.routes"))
        this.app.use(this.paths.driver, require("./routes/driver.routes"))
<<<<<<< HEAD
        this.app.use(this.paths.admin, require("./routes/adminNetwork.routes"))
=======
        this.app.use(this.paths.adminNotifications, require("./routes/adminNotifications.routes"))
        this.app.use(this.paths.admin, require("./routes/adminFleet.routes"))
        this.app.use(this.paths.admin, require("./routes/adminShifts.routes"))
        this.app.use(this.paths.admin, require("./routes/adminMonitoring.routes"))
        this.app.use(this.paths.notifications, require("./routes/notifications.routes"))
    }

    errorHandling() {
        this.app.use(notFound)
        this.app.use(errorHandler)
>>>>>>> origin/Develop
    }

    async connectDatabase() {
        await db.authenticate()
        await syncDatabase(db)
    }

    async listen() {
        await this.connectDatabase()

        this.app.listen(this.port, () => {
            console.log(`Servidor disponible en http://localhost:${this.port}`)
        })
    }
}

module.exports = Server
