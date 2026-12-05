import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import React, { ReactNode } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  SafeAreaView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import { cardShadow, colors, font, radius, spacing } from "./theme";

export type IconName = keyof typeof Ionicons.glyphMap;

export function AppScreen({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <SafeAreaView style={[styles.screen, style]}>
      <StatusBar style="light" />
      {children}
    </SafeAreaView>
  );
}

export function Header({
  title,
  subtitle,
  right,
  left,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  left?: ReactNode;
}) {
  return (
    <View style={styles.header}>
      {left}
      <View style={{ flex: 1 }}>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={styles.headerRight}>{right}</View> : null}
    </View>
  );
}

export function IconButton({
  name,
  onPress,
  label,
  tone = "default",
  size = 20,
  disabled = false,
}: {
  name: IconName;
  onPress: () => void;
  label: string;
  tone?: "default" | "danger" | "primary";
  size?: number;
  disabled?: boolean;
}) {
  const color =
    tone === "danger" ? colors.danger : tone === "primary" ? colors.primary : colors.muted;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.iconButton, disabled && { opacity: 0.45 }]}
    >
      <Ionicons name={name} size={size} color={color} />
    </TouchableOpacity>
  );
}

export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({
  title,
  right,
}: {
  title: string;
  right?: ReactNode;
}) {
  return (
    <View style={styles.sectionTitle}>
      <Text style={styles.sectionTitleText}>{title}</Text>
      {right}
    </View>
  );
}

export function Button({
  label,
  onPress,
  icon,
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "md" | "sm";
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const isDisabled = disabled || loading;
  const palette =
    variant === "secondary"
      ? { background: colors.surfaceAlt, border: colors.border, text: colors.text }
      : variant === "ghost"
      ? { background: "transparent", border: "transparent", text: colors.muted }
      : variant === "danger"
      ? { background: colors.danger, border: colors.danger, text: colors.white }
      : { background: colors.primary, border: colors.primary, text: colors.white };

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[
        styles.button,
        size === "sm" && styles.buttonSmall,
        {
          backgroundColor: palette.background,
          borderColor: palette.border,
        },
        isDisabled && { opacity: 0.5 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.text} size="small" />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={size === "sm" ? 14 : 17} color={palette.text} /> : null}
          <Text
            style={[
              styles.buttonText,
              size === "sm" && styles.buttonTextSmall,
              { color: palette.text },
            ]}
          >
            {label}
          </Text>
        </>
      )}
    </TouchableOpacity>
  );
}

export function Badge({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "success" | "warning" | "danger" | "info";
}) {
  const palette =
    tone === "success"
      ? { bg: "rgba(16, 185, 129, 0.14)", text: colors.primary }
      : tone === "warning"
      ? { bg: "rgba(251, 191, 36, 0.14)", text: colors.warning }
      : tone === "danger"
      ? { bg: "rgba(244, 63, 94, 0.14)", text: colors.danger }
      : tone === "info"
      ? { bg: "rgba(56, 189, 248, 0.14)", text: colors.sky }
      : { bg: colors.surfaceAlt, text: colors.muted };
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.badgeText, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

export function Pill({
  label,
  active = false,
  onPress,
  icon,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
  icon?: IconName;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.pill, active && styles.pillActive]}
    >
      {icon ? (
        <Ionicons name={icon} size={13} color={active ? colors.white : colors.muted} />
      ) : null}
      <Text style={[styles.pillText, active && styles.pillTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function Field({
  label,
  icon,
  style,
  ...props
}: TextInputProps & {
  label?: string;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ marginBottom: spacing.sm + 2 }, style]}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <View style={styles.fieldShell}>
        {icon ? <Ionicons name={icon} size={16} color={colors.faint} /> : null}
        <TextInput
          placeholderTextColor={colors.faint}
          style={styles.fieldInput}
          selectionColor={colors.primary}
          {...props}
        />
      </View>
    </View>
  );
}

export function StatCard({
  label,
  value,
  icon,
  hint,
  tone = "primary",
  style,
}: {
  label: string;
  value: string;
  icon: IconName;
  hint?: string;
  tone?: "primary" | "sky" | "warning" | "danger";
  style?: StyleProp<ViewStyle>;
}) {
  const accent =
    tone === "sky"
      ? colors.sky
      : tone === "warning"
      ? colors.warning
      : tone === "danger"
      ? colors.danger
      : colors.primary;
  return (
    <View style={[styles.statCard, style]}>
      <View style={[styles.statIcon, { backgroundColor: `${accent}1F` }]}>
        <Ionicons name={icon} size={17} color={accent} />
      </View>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, { color: accent }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {hint ? <Text style={styles.statHint}>{hint}</Text> : null}
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon: IconName;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <Card style={styles.emptyCard}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={26} color={colors.faint} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyMessage}>{message}</Text>
      {actionLabel && onAction ? (
        <Button label={actionLabel} onPress={onAction} variant="secondary" size="sm" />
      ) : null}
    </Card>
  );
}

export function LoadingBlock({ label = "Loading…" }: { label?: string }) {
  return (
    <View style={styles.loadingBlock}>
      <ActivityIndicator color={colors.primary} />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

export type BottomTabItem<T extends string> = {
  id: T;
  label: string;
  icon: IconName;
  badge?: number;
};

export function BottomTabs<T extends string>({
  items,
  active,
  onSelect,
}: {
  items: BottomTabItem<T>[];
  active: T;
  onSelect: (id: T) => void;
}) {
  return (
    <View style={styles.tabBar}>
      {items.map((item) => {
        const isActive = active === item.id;
        const showBadge = Boolean(item.badge && item.badge > 0);
        return (
          <TouchableOpacity
            key={item.id}
            style={[styles.tabItem, isActive && styles.tabItemActive]}
            onPress={() => onSelect(item.id)}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: isActive }}
          >
            <View>
              <Ionicons
                name={isActive ? item.icon : (`${item.icon}-outline` as IconName)}
                size={21}
                color={isActive ? colors.primary : colors.faint}
              />
              {showBadge ? (
                <View style={styles.tabBadge}>
                  <Text style={styles.tabBadgeText}>{item.badge}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>{item.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function SaleSuccessModal({
  visible,
  receiptNumber,
  total,
  hint,
  onNext,
  onDone,
  nextLabel = "Start next sale",
  doneLabel = "Back to today",
}: {
  visible: boolean;
  receiptNumber?: string;
  total: number;
  hint?: string;
  onNext: () => void;
  onDone: () => void;
  nextLabel?: string;
  doneLabel?: string;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDone}>
      <View style={styles.modalBackdrop}>
        <View style={styles.successCard}>
          <View style={styles.successIcon}>
            <Ionicons name="checkmark" size={32} color={colors.white} />
          </View>
          <Text style={styles.successTitle}>Sale complete</Text>
          {receiptNumber ? <Text style={styles.successReceipt}>{receiptNumber}</Text> : null}
          <Text style={styles.successTotal}>
            ₦{Number(total || 0).toLocaleString("en-NG")}
          </Text>
          <Text style={styles.successHint}>
            {hint ?? "Stock and today's totals are up to date."}
          </Text>
          <Button label={nextLabel} icon="add" onPress={onNext} style={{ alignSelf: "stretch" }} />
          <Button label={doneLabel} variant="ghost" onPress={onDone} style={{ alignSelf: "stretch" }} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.lg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  headerTitle: {
    color: colors.text,
    fontSize: font.heading,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    color: colors.muted,
    fontSize: font.small,
    marginTop: 2,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    ...cardShadow,
  },
  sectionTitle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
  },
  sectionTitleText: {
    color: colors.muted,
    fontSize: font.tiny,
    fontWeight: "800",
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  buttonSmall: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
  },
  buttonText: {
    fontSize: font.body,
    fontWeight: "800",
  },
  buttonTextSmall: {
    fontSize: font.small,
  },
  badge: {
    alignSelf: "flex-start",
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  badgeText: {
    fontSize: font.tiny,
    fontWeight: "800",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  pillText: {
    color: colors.muted,
    fontSize: font.small,
    fontWeight: "800",
  },
  pillTextActive: {
    color: colors.white,
  },
  fieldLabel: {
    color: colors.muted,
    fontSize: font.tiny,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  fieldShell: {
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  fieldInput: {
    flex: 1,
    color: colors.text,
    fontSize: font.body,
    paddingVertical: spacing.sm + 2,
  },
  statCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    ...cardShadow,
  },
  statIcon: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },
  statLabel: {
    color: colors.muted,
    fontSize: font.tiny,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  statValue: {
    fontSize: font.heading,
    fontWeight: "900",
    marginTop: 3,
  },
  statHint: {
    color: colors.faint,
    fontSize: font.tiny,
    marginTop: 2,
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: spacing.xxl,
  },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceAlt,
    marginBottom: spacing.md,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: "800",
  },
  emptyMessage: {
    color: colors.muted,
    fontSize: font.small,
    textAlign: "center",
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  loadingBlock: {
    paddingVertical: spacing.xxl,
    alignItems: "center",
    gap: spacing.sm,
  },
  loadingText: {
    color: colors.muted,
    fontSize: font.small,
  },
  tabBar: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: "rgba(11, 21, 38, 0.98)",
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.xs,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingVertical: 5,
    borderRadius: radius.md,
  },
  tabItemActive: {
    backgroundColor: "rgba(16, 185, 129, 0.1)",
  },
  tabLabel: {
    color: colors.faint,
    fontSize: font.tiny,
    fontWeight: "700",
  },
  tabLabelActive: {
    color: colors.primary,
  },
  tabBadge: {
    position: "absolute",
    top: -5,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.danger,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  tabBadgeText: {
    color: colors.white,
    fontSize: 9,
    fontWeight: "900",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(2, 6, 23, 0.82)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  successCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: "center",
    gap: spacing.sm,
  },
  successIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
    shadowColor: colors.primary,
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  successTitle: {
    color: colors.text,
    fontSize: font.heading,
    fontWeight: "900",
  },
  successReceipt: {
    color: colors.muted,
    fontSize: font.small,
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
  },
  successTotal: {
    color: colors.primary,
    fontSize: 30,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  successHint: {
    color: colors.faint,
    fontSize: font.small,
    textAlign: "center",
    lineHeight: 18,
    marginBottom: spacing.sm,
  },
});
