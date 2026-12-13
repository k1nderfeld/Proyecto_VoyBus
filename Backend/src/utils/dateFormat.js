const DISPLAY_TIME_ZONE = process.env.DISPLAY_TIME_ZONE || "America/Santiago"

const timeFormatter = new Intl.DateTimeFormat("es-CL", {
    timeZone: DISPLAY_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
})

const dateFormatter = new Intl.DateTimeFormat("es-CL", {
    timeZone: DISPLAY_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
})

const formatTime = (date) => timeFormatter.format(new Date(date))

const formatDate = (date) => dateFormatter.format(new Date(date))

const formatTimeRange = (start, end) => `${formatTime(start)}–${formatTime(end)}`

module.exports = {
    formatTime,
    formatDate,
    formatTimeRange
}
