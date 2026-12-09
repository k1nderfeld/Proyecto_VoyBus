// Carga los datos iniciales. Es idempotente: se puede ejecutar varias veces sin duplicar registros.
// Uso: npm run seed
require("dotenv").config({ quiet: true })

const db = require("../config/database")
const syncDatabase = require("../utils/syncDatabase")
require("../models")
const seedNetwork = require("./network.seed")
const seedHistory = require("./history.seed")
const seedOperation = require("./operation.seed")

const run = async () => {
    await db.authenticate()
    await syncDatabase(db)
    await seedNetwork()
    await seedHistory()
    // Después del historial: asocia el viaje en curso del conductor demo a su turno.
    await seedOperation()
    await db.close()
}

run().catch((error) => {
    console.error("No se pudieron cargar los datos iniciales:", error.message)
    process.exit(1)
})
