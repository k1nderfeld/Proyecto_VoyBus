import { useEffect, useMemo, useRef } from "react"
import { StyleSheet, View } from "react-native"
import { AppText } from "./AppText"
import { useTheme } from "../context/ThemeContext"
import { ANTOFAGASTA_REGION, createProjection, polylinePath } from "../lib/geo"

const WIDTH = 800
const HEIGHT = 460

// Versión web del mapa, solo para probar en el navegador durante el desarrollo:
// react-native-maps no funciona en web. Dibuja un esquema (SVG del navegador) con los mismos datos
// y las mismas props que NetworkMap.native.js. En el teléfono siempre se usa el mapa real.
export function NetworkMap({
    markers = [],
    path = [],
    pathColor,
    selectedId,
    onMarkerPress,
    onRegionChange,
    onMapPress,
    initialRegion = ANTOFAGASTA_REGION,
    style
}) {
    const { colors, radius } = useTheme()
    const regionRef = useRef(onRegionChange)

    useEffect(() => {
        regionRef.current = onRegionChange
    })

    // Sin mapa que mover, se informa una sola zona amplia para que se carguen los paraderos.
    useEffect(() => {
        regionRef.current?.(initialRegion)
    }, [initialRegion])

    const projected = useMemo(() => {
        const projection = createProjection([...path, ...markers], { width: WIDTH, height: HEIGHT, padding: 40 })
        const place = (item) => ({ ...item, ...projection.project(item) })

        return projection
            ? { projection, path: path.map(place), markers: markers.map(place) }
            : { projection: null, path: [], markers: [] }
    }, [markers, path])

    // Con onMapPress, tocar el esquema informa la coordenada del punto tocado (por ejemplo, para ubicar
    // un paradero). Las coordenadas del clic se pasan a las del lienzo y luego a latitud y longitud.
    const pressMap = (event) => {
        const svg = event.currentTarget.ownerSVGElement
        if (!svg || !projected.projection) return

        const point = svg.createSVGPoint()
        point.x = event.clientX
        point.y = event.clientY
        const { x, y } = point.matrixTransform(svg.getScreenCTM().inverse())
        const coordinate = projected.projection.unproject(x, y)

        onMapPress({
            latitude: Math.round(coordinate.latitude * 1000000) / 1000000,
            longitude: Math.round(coordinate.longitude * 1000000) / 1000000
        })
    }

    return (
        <View
            style={[
                styles.wrapper,
                { borderRadius: radius.lg, borderColor: colors.border, backgroundColor: colors.surfaceAlt },
                style
            ]}
        >
            <svg
                width="100%"
                style={{ flex: 1, minHeight: 0 }}
                viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                preserveAspectRatio="xMidYMid meet"
                role="img"
                aria-label="Mapa esquemático"
            >
                {onMapPress && (
                    <rect
                        width={WIDTH}
                        height={HEIGHT}
                        fill="transparent"
                        style={{ cursor: "crosshair" }}
                        onClick={pressMap}
                    />
                )}
                {projected.path.length > 1 && (
                    <path
                        d={polylinePath(projected.path)}
                        fill="none"
                        stroke={pathColor ?? colors.primary}
                        strokeWidth={8}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                )}
                {projected.markers.map((marker) => {
                    const selected = marker.id === selectedId

                    return (
                        <circle
                            key={marker.id}
                            cx={marker.x}
                            cy={marker.y}
                            r={selected ? 16 : 11}
                            fill={selected ? colors.primaryStrong : marker.color ?? colors.accent}
                            stroke={colors.surface}
                            strokeWidth={4}
                            style={{ cursor: onMarkerPress ? "pointer" : "default" }}
                            onClick={() => onMarkerPress?.(marker.id)}
                        >
                            <title>{marker.title}</title>
                        </circle>
                    )
                })}
            </svg>
            <View style={styles.caption}>
                <AppText variant="caption" tone="muted">
                    Vista esquemática (en el teléfono se muestra el mapa real)
                </AppText>
            </View>
        </View>
    )
}

const styles = StyleSheet.create({
    wrapper: {
        overflow: "hidden",
        borderWidth: 1,
        minHeight: 220
    },
    // La leyenda va debajo del dibujo y no encima, para no tapar los paraderos cercanos al borde.
    caption: {
        paddingHorizontal: 12,
        paddingBottom: 8
    }
})
