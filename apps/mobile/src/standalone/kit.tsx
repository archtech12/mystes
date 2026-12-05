import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import React, { ReactNode, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import { Card, IconButton, IconName, Pill } from "../ui/components";
import { colors, font, radius, spacing } from "../ui/theme";

export type Option = { label: string; value: string; hint?: string };

export function ChoiceField({
  label,
  value,
  placeholder = "Select…",
  options,
  onSelect,
  disabled = false,
  hint,
}: {
  label?: string;
  value: string;
  placeholder?: string;
  options: Option[];
  onSelect: (value: string) => void;
  disabled?: boolean;
  hint?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  return (
    <View style={{ marginBottom: spacing.sm + 2 }}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => {
          if (!disabled) setOpen(true);
        }}
        style={[styles.choice, disabled && { opacity: 0.6 }]}
        accessibilityRole="button"
        accessibilityLabel={`${label ?? "Select"}: ${selected?.label ?? placeholder}`}
      >
        <Text style={[styles.choiceText, !selected && { color: colors.faint }]} numberOfLines={1}>
          {selected?.label ?? placeholder}
        </Text>
        <Ionicons name={disabled ? "lock-closed" : "chevron-down"} size={16} color={colors.faint} />
      </TouchableOpacity>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.pickerBackdrop}>
          <View style={styles.pickerCard}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>{label ?? "Choose"}</Text>
              <IconButton name="close" label="Close" onPress={() => setOpen(false)} />
            </View>
            <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
              {options.length === 0 ? (
                <Text style={styles.pickerEmpty}>No options available yet.</Text>
              ) : (
                options.map((option) => {
                  const active = option.value === value;
                  return (
                    <TouchableOpacity
                      key={option.value}
                      style={[styles.pickerRow, active && styles.pickerRowActive]}
                      onPress={() => {
                        onSelect(option.value);
                        setOpen(false);
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.pickerRowText, active && { color: colors.primary }]}>
                          {option.label}
                        </Text>
                        {option.hint ? <Text style={styles.hint}>{option.hint}</Text> : null}
                      </View>
                      {active ? <Ionicons name="checkmark" size={17} color={colors.primary} /> : null}
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

export function ToggleRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <TouchableOpacity
      style={styles.toggleRow}
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
    >
      <View style={[styles.checkbox, value && styles.checkboxOn]}>
        {value ? <Ionicons name="checkmark" size={14} color={colors.white} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.toggleLabel}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
    </TouchableOpacity>
  );
}

export function ModalScreen({
  visible,
  title,
  subtitle,
  onClose,
  children,
  footer,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <SafeAreaView style={styles.modalScreen}>
        <StatusBar style="light" />
        <View style={styles.modalHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.modalTitle} numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text style={styles.modalSubtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          <IconButton name="close" label="Close" onPress={onClose} />
        </View>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.modalBody}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
        {footer ? <View style={styles.modalFooter}>{footer}</View> : null}
      </SafeAreaView>
    </Modal>
  );
}

export function SubHeader({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  right?: ReactNode;
}) {
  return (
    <View style={styles.subHeader}>
      <TouchableOpacity onPress={onBack} style={styles.backButton} accessibilityLabel="Go back">
        <Ionicons name="chevron-back" size={20} color={colors.text} />
      </TouchableOpacity>
      <View style={{ flex: 1 }}>
        <Text style={styles.subTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function ScreenTabs<T extends string>({
  tabs,
  active,
  onSelect,
}: {
  tabs: { id: T; label: string }[];
  active: T;
  onSelect: (id: T) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.screenTabs}
    >
      {tabs.map((tab) => (
        <Pill
          key={tab.id}
          label={tab.label}
          active={tab.id === active}
          onPress={() => onSelect(tab.id)}
        />
      ))}
    </ScrollView>
  );
}

export function InfoRow({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "default" | "positive" | "negative";
}) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text
        style={[
          styles.infoValue,
          tone === "positive" && { color: colors.primary },
          tone === "negative" && { color: colors.danger },
        ]}
        numberOfLines={2}
      >
        {value}
      </Text>
    </View>
  );
}

export function MenuRow({
  icon,
  title,
  subtitle,
  badge,
  onPress,
  tone = "default",
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  badge?: string;
  onPress: () => void;
  tone?: "default" | "danger";
}) {
  return (
    <TouchableOpacity onPress={onPress} style={styles.menuRow} accessibilityRole="button">
      <View
        style={[
          styles.menuIcon,
          tone === "danger" && { backgroundColor: "rgba(244, 63, 94, 0.14)" },
        ]}
      >
        <Ionicons name={icon} size={20} color={tone === "danger" ? colors.danger : colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.menuTitle}>{title}</Text>
        <Text style={styles.menuSubtitle} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>
      {badge ? <Text style={styles.menuBadge}>{badge}</Text> : null}
      <Ionicons name="chevron-forward" size={17} color={colors.faint} />
    </TouchableOpacity>
  );
}

export function SectionCard({
  title,
  right,
  children,
  style,
}: {
  title: string;
  right?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Card style={style}>
      <View style={styles.sectionCardHead}>
        <Text style={styles.sectionCardTitle}>{title}</Text>
        {right}
      </View>
      {children}
    </Card>
  );
}

export function EmptyLine({ text }: { text: string }) {
  return <Text style={styles.emptyLine}>{text}</Text>;
}

export function Divider() {
  return <View style={styles.divider} />;
}

const styles = StyleSheet.create({
  fieldLabel: {
    color: colors.muted,
    fontSize: font.tiny,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  choice: {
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
  choiceText: {
    flex: 1,
    color: colors.text,
    fontSize: font.body,
  },
  hint: {
    color: colors.faint,
    fontSize: font.tiny,
    marginTop: 3,
    lineHeight: 15,
  },
  pickerBackdrop: {
    flex: 1,
    backgroundColor: "rgba(2, 6, 23, 0.82)",
    justifyContent: "flex-end",
  },
  pickerCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  pickerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
  },
  pickerTitle: {
    color: colors.text,
    fontSize: font.heading,
    fontWeight: "800",
  },
  pickerEmpty: {
    color: colors.muted,
    fontSize: font.small,
    paddingVertical: spacing.lg,
    textAlign: "center",
  },
  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceAlt,
    borderRadius: radius.sm,
  },
  pickerRowActive: {
    backgroundColor: "rgba(16, 185, 129, 0.08)",
  },
  pickerRowText: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: "600",
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.xs,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  toggleLabel: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: "600",
  },
  modalScreen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    color: colors.text,
    fontSize: font.heading,
    fontWeight: "800",
  },
  modalSubtitle: {
    color: colors.muted,
    fontSize: font.small,
    marginTop: 2,
  },
  modalBody: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  modalFooter: {
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  subHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  subTitle: {
    color: colors.text,
    fontSize: font.heading,
    fontWeight: "800",
  },
  subSubtitle: {
    color: colors.muted,
    fontSize: font.small,
    marginTop: 1,
  },
  screenTabs: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingVertical: 6,
  },
  infoLabel: {
    color: colors.muted,
    fontSize: font.small,
    flexShrink: 0,
  },
  infoValue: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "700",
    textAlign: "right",
    flex: 1,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceAlt,
  },
  menuIcon: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(16, 185, 129, 0.12)",
  },
  menuTitle: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: "700",
  },
  menuSubtitle: {
    color: colors.muted,
    fontSize: font.tiny,
    marginTop: 2,
    lineHeight: 15,
  },
  menuBadge: {
    color: colors.primary,
    fontSize: font.small,
    fontWeight: "800",
  },
  sectionCardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
  },
  sectionCardTitle: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: "800",
  },
  emptyLine: {
    color: colors.faint,
    fontSize: font.small,
    paddingVertical: spacing.sm,
  },
  divider: {
    height: 1,
    backgroundColor: colors.surfaceAlt,
    marginVertical: spacing.sm,
  },
});
