import { useCallback, useEffect, useRef, useState } from "react"
import { AppState } from "react-native"

// Consulta la API cada intervalMs mientras la pantalla está abierta, y otra vez al volver la app al frente.
// A diferencia de useApiData, si una consulta falla (por ejemplo sin conexión) conserva el último dato
// recibido y su hora, para mostrar la información conocida con un aviso. Cambiar deps reinicia la consulta.
export function usePolledData(loader, intervalMs, deps = []) {
    const loaderRef = useRef(loader)
    const [version, setVersion] = useState(0)
    const [result, setResult] = useState({ key: null, data: null, error: null, receivedAt: null })

    useEffect(() => {
        loaderRef.current = loader
    })

    const key = JSON.stringify(deps)

    useEffect(() => {
        let active = true
        let controller = null

        const load = () => {
            controller?.abort()
            controller = new AbortController()

            Promise.resolve(loaderRef.current({ signal: controller.signal }))
                .then((data) => {
                    if (active) setResult({ key, data, error: null, receivedAt: new Date() })
                })
                .catch((error) => {
                    if (!active || error.name === "AbortError") return

                    setResult((previous) => {
                        const same = previous.key === key
                        return {
                            key,
                            data: same ? previous.data : null,
                            error: error.message,
                            receivedAt: same ? previous.receivedAt : null
                        }
                    })
                })
        }

        load()
        const timer = setInterval(load, intervalMs)
        const appState = AppState.addEventListener("change", (status) => {
            if (status === "active") load()
        })

        return () => {
            active = false
            controller?.abort()
            clearInterval(timer)
            appState.remove()
        }
    }, [key, version, intervalMs])

    const reload = useCallback(() => setVersion((current) => current + 1), [])
    const current = result.key === key ? result : null

    return {
        data: current?.data ?? null,
        error: current?.error ?? null,
        receivedAt: current?.receivedAt ?? null,
        loading: !current,
        reload
    }
}
