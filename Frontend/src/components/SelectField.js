import { useMemo, useState } from "react"
import { FlatList, Modal, Pressable, StyleSheet, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { Ionicons } from "@expo/vector-icons"
import { AppText } from "./AppText"
import { SearchBar } from "./SearchBar"
import { EmptyState, ErrorState, Loader } from "./States"
import { useTheme } from "../context/ThemeContext"

const normalize = (value) =>
    String(value ?? "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()

// Campo para elegir una opción de una lista con búsqueda, que se abre en una ventana a pantalla completa.
// options: [{ value, label, description?, leading?, disabled?, disabledReason? }]. Las opciones
// deshabilitadas se muestran con su motivo, pero no se pueden elegir.
export function SelectField({
    label,
    accessibilityLabel = label,
    title = label,
    value,
    options,
    onChange,
    error,
    hint,
    icon,
    placeholder = "Elegir",
    searchPlaceholder = "Buscar",
    emptyTitle = "Sin resultados",
    loading = false,
    loadError = null,
    onRetry
}) {
    const { colors, radius } = useTheme()
    const [open, setOpen] = useState(false)
    const [search, setSearch] = useState("")
    const selected = options?.find((option) => option.value === value)

    const filtered = useMemo(() => {
        const term = normalize(search.trim())
        if (!term) return options ?? []
        return (options ?? []).filter((option) =>
            normalize(`${option.label} ${option.description ?? ""} ${option.searchText ?? ""}`).includes(term)
        )
    }, [options, search])

    const close = () => {
        setOpen(false)
        setSearch("")
    }

    const choose = (option) => {
        onChange(option.value)
        close()
    }

    return (
        <View style={styles.field}>
            {label && (
                <AppText variant="label" tone="soft">
                    {label}
                </AppText>
            )}
            <Pressable
                onPress={() => setOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={`${accessibilityLabel}: ${selected ? selected.label : "sin elegir"}`}
                style={({ pressed }) => [
                    styles.box,
                    {
                        borderColor: error ? colors.danger : colors.border,
                        borderRadius: radius.md,
                        backgroundColor: colors.surface,
                        opacity: pressed ? 0.8 : 1
                    }
                ]}
            >
                {selected?.leading ?? (icon && <Ionicons name={icon} size={19} color={colors.muted} />)}
                <View style={styles.text}>
                    <AppText variant="body" tone={selected ? "default" : "muted"} numberOfLines={1}>
                        {selected ? selected.label : placeholder}
                    </AppText>
                    {selected?.description && (
                        <AppText variant="caption" tone="muted" numberOfLines={1}>
                            {selected.description}
                        </AppText>
                    )}
                </View>
                <Ionicons name="chevron-down" size={18} color={colors.muted} />
            </Pressable>
            {error ? (
                <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
                    {error}
                </AppText>
            ) : hint ? (
                <AppText variant="caption" tone="muted">
                    {hint}
                </AppText>
            ) : null}

            <Modal visible={open} animationType="slide" onRequestClose={close}>
                <SafeAreaView style={[styles.sheet, { backgroundColor: colors.background }]}>
                    <View style={styles.sheetHeader}>
                        <AppText variant="subtitle" accessibilityRole="header" style={styles.text}>
                            {title}
                        </AppText>
                        <Pressable
                            onPress={close}
                            hitSlop={12}
                            accessibilityRole="button"
                            accessibilityLabel="Cerrar"
                            style={[styles.close, { backgroundColor: colors.surfaceAlt }]}
                        >
                            <Ionicons name="close" size={20} color={colors.text} />
                        </Pressable>
                    </View>
                    <SearchBar value={search} onChangeText={setSearch} placeholder={searchPlaceholder} />

                    {loading && !options ? (
                        <Loader label="Cargando opciones" />
                    ) : loadError ? (
                        <ErrorState message={loadError} onRetry={onRetry} />
                    ) : (
                        <FlatList
                            data={filtered}
                            keyExtractor={(option) => String(option.value)}
                            keyboardShouldPersistTaps="handled"
                            contentContainerStyle={styles.list}
                            ListEmptyComponent={<EmptyState icon="search-outline" title={emptyTitle} />}
                            renderItem={({ item }) => (
                                <OptionRow option={item} selected={item.value === value} onPress={() => choose(item)} />
                            )}
                        />
                    )}
                </SafeAreaView>
            </Modal>
        </View>
    )
}

function OptionRow({ option, selected, onPress }) {
    const { colors, radius } = useTheme()

    return (
        <Pressable
            onPress={onPress}
            disabled={option.disabled}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled: Boolean(option.disabled) }}
            accessibilityLabel={[option.label, option.description, option.disabledReason].filter(Boolean).join(", ")}
            style={({ pressed }) => [
                styles.option,
                {
                    borderRadius: radius.md,
                    backgroundColor: selected ? colors.primarySoft : colors.surface,
                    borderColor: selected ? colors.primary : colors.border,
                    opacity: option.disabled ? 0.55 : pressed ? 0.8 : 1
                }
            ]}
        >
            {option.leading}
            <View style={styles.text}>
                <AppText variant="label">{option.label}</AppText>
                {option.description && (
                    <AppText variant="caption" tone="muted">
                        {option.description}
                    </AppText>
                )}
                {option.disabled && option.disabledReason && (
                    <AppText variant="caption" tone="warning">
                        {option.disabledReason}
                    </AppText>
                )}
            </View>
            <Ionicons
                name={selected ? "radio-button-on" : "radio-button-off"}
                size={22}
                color={selected ? colors.primary : colors.muted}
            />
        </Pressable>
    )
}

const styles = StyleSheet.create({
    field: {
        gap: 6
    },
    box: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        borderWidth: 1.5,
        paddingHorizontal: 14,
        paddingVertical: 8,
        minHeight: 52
    },
    text: {
        flex: 1,
        gap: 2
    },
    sheet: {
        flex: 1,
        paddingHorizontal: 20,
        paddingTop: 12,
        gap: 12
    },
    sheetHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12
    },
    close: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: "center",
        justifyContent: "center"
    },
    list: {
        gap: 8,
        paddingBottom: 32
    },
    option: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        borderWidth: 1.5,
        padding: 12
    }
})
