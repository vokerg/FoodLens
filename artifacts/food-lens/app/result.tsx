import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { AnalysisItem, useAnalysis } from "@/contexts/AnalysisContext";
import { useColors } from "@/hooks/useColors";

const DAILY_CHOLESTEROL_LIMIT = 300;
const BASE_URL = `https://${process.env.EXPO_PUBLIC_DOMAIN}`;

function NutrientCard({
  label,
  value,
  unit,
  highlight,
}: {
  label: string;
  value: number;
  unit: string;
  highlight?: boolean;
}) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.nutrientCard,
        {
          backgroundColor: highlight ? (colors.moderateBg as string) : colors.card,
          borderColor: highlight ? (colors.moderate as string) : colors.border,
        },
      ]}
    >
      <Text
        style={[
          styles.nutrientValue,
          { color: highlight ? (colors.moderate as string) : colors.foreground },
        ]}
      >
        {value}
      </Text>
      <Text style={[styles.nutrientUnit, { color: colors.mutedForeground }]}>{unit}</Text>
      <Text style={[styles.nutrientLabel, { color: colors.mutedForeground }]}>{label}</Text>
    </View>
  );
}

function CholesterolBar({ value, limit }: { value: number; limit: number }) {
  const colors = useColors();
  const pct = Math.min(value / limit, 1);
  const barAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    barAnim.setValue(0);
    Animated.timing(barAnim, {
      toValue: pct,
      duration: 900,
      delay: 200,
      useNativeDriver: false,
    }).start();
  }, [barAnim, pct]);

  const barColor =
    pct < 0.33
      ? (colors.healthy as string)
      : pct < 0.67
        ? (colors.moderate as string)
        : (colors.unhealthy as string);

  return (
    <View style={styles.cholesterolSection}>
      <View style={styles.cholesterolHeader}>
        <Text style={[styles.cholesterolLabel, { color: colors.foreground }]}>Cholesterol</Text>
        <Text style={[styles.cholesterolValue, { color: colors.foreground }]}>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20 }}>{value}</Text>
          <Text style={{ color: colors.mutedForeground, fontSize: 13 }}> mg</Text>
        </Text>
      </View>
      <View style={[styles.barBg, { backgroundColor: colors.muted }]}>
        <Animated.View
          style={[
            styles.barFill,
            {
              backgroundColor: barColor,
              width: barAnim.interpolate({
                inputRange: [0, 1],
                outputRange: ["0%", "100%"],
              }),
            },
          ]}
        />
      </View>
      <View style={styles.barLabels}>
        <Text style={[styles.barLabel, { color: colors.mutedForeground }]}>0 mg</Text>
        <Text style={[styles.barLabel, { color: colors.mutedForeground }]}>
          {limit} mg daily limit
        </Text>
      </View>
    </View>
  );
}

function VerdictSection({ item }: { item: AnalysisItem }) {
  const colors = useColors();
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim, item.verdict]);

  const verdictConfig = {
    healthy: {
      icon: "check-circle" as const,
      label: "Healthy Choice",
      bg: colors.healthyBg as string,
      color: colors.healthy as string,
    },
    moderate: {
      icon: "alert-circle" as const,
      label: "Moderate Impact",
      bg: colors.moderateBg as string,
      color: colors.moderate as string,
    },
    unhealthy: {
      icon: "x-circle" as const,
      label: "High Impact",
      bg: colors.unhealthyBg as string,
      color: colors.unhealthy as string,
    },
  };
  const config = verdictConfig[item.verdict];

  return (
    <Animated.View style={[styles.verdictBox, { backgroundColor: config.bg, opacity: fadeAnim }]}>
      <View style={styles.verdictRow}>
        <Feather name={config.icon} size={24} color={config.color} />
        <Text style={[styles.verdictLabel, { color: config.color }]}>{config.label}</Text>
      </View>
      <Text style={[styles.verdictReason, { color: colors.foreground }]}>
        {item.verdictReason}
      </Text>
    </Animated.View>
  );
}

function FoodNameRow({
  item,
  onReanalyzed,
}: {
  item: AnalysisItem;
  onReanalyzed: (updated: Omit<AnalysisItem, "id" | "timestamp" | "imageUri">) => void;
}) {
  const colors = useColors();
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(item.foodName);
  const [isReanalyzing, setIsReanalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<TextInput>(null);

  function startEditing() {
    setEditText(item.foodName);
    setIsEditing(true);
    setError(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setTimeout(() => inputRef.current?.focus(), 50);
  }

  function cancelEditing() {
    setIsEditing(false);
    setEditText(item.foodName);
    setError(null);
  }

  async function handleReanalyze() {
    const trimmed = editText.trim();
    if (!trimmed || trimmed === item.foodName) {
      setIsEditing(false);
      return;
    }
    setIsReanalyzing(true);
    setError(null);
    try {
      const response = await fetch(`${BASE_URL}/api/food/reanalyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ foodDescription: trimmed }),
      });
      if (!response.ok) throw new Error("Re-analysis failed");
      const data = (await response.json()) as Omit<AnalysisItem, "id" | "timestamp" | "imageUri">;
      setIsEditing(false);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onReanalyzed(data);
    } catch {
      setError("Re-analysis failed. Please try again.");
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsReanalyzing(false);
    }
  }

  if (isEditing) {
    return (
      <View style={styles.editContainer}>
        <View
          style={[
            styles.editInputRow,
            { borderColor: colors.primary, backgroundColor: colors.card },
          ]}
        >
          <TextInput
            ref={inputRef}
            value={editText}
            onChangeText={setEditText}
            style={[styles.editInput, { color: colors.foreground }]}
            placeholderTextColor={colors.mutedForeground}
            placeholder="Describe the food..."
            autoCapitalize="none"
            returnKeyType="done"
            onSubmitEditing={handleReanalyze}
            editable={!isReanalyzing}
          />
          {!isReanalyzing && (
            <Pressable
              onPress={cancelEditing}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
            >
              <Feather name="x" size={18} color={colors.mutedForeground} />
            </Pressable>
          )}
        </View>

        <Text style={[styles.editHint, { color: colors.mutedForeground }]}>
          Correct the food name to recalculate all nutrition values
        </Text>

        {error && (
          <Text style={[styles.editError, { color: colors.unhealthy as string }]}>{error}</Text>
        )}

        <Pressable
          style={({ pressed }) => [
            styles.reanalyzeBtn,
            {
              backgroundColor:
                isReanalyzing || !editText.trim()
                  ? colors.muted
                  : colors.primary,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
          onPress={handleReanalyze}
          disabled={isReanalyzing || !editText.trim()}
        >
          {isReanalyzing ? (
            <>
              <ActivityIndicator size="small" color="#fff" />
              <Text style={styles.reanalyzeBtnText}>Re-analyzing...</Text>
            </>
          ) : (
            <>
              <Feather name="refresh-cw" size={16} color={isReanalyzing || !editText.trim() ? colors.mutedForeground : "#fff"} />
              <Text
                style={[
                  styles.reanalyzeBtnText,
                  {
                    color:
                      !editText.trim() ? colors.mutedForeground : "#fff",
                  },
                ]}
              >
                Re-analyze
              </Text>
            </>
          )}
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.foodNameRow}>
      <Text style={[styles.foodName, { color: colors.foreground, flex: 1 }]}>
        {item.foodName}
      </Text>
      <Pressable
        style={({ pressed }) => [
          styles.editBtn,
          { backgroundColor: colors.secondary, opacity: pressed ? 0.6 : 1 },
        ]}
        onPress={startEditing}
        hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
      >
        <Feather name="edit-2" size={14} color={colors.primary} />
      </Pressable>
    </View>
  );
}

export default function ResultScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { currentAnalysis, setCurrentAnalysis, updateInHistory } = useAnalysis();

  const item = currentAnalysis;
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  async function handleReanalyzed(
    updated: Omit<AnalysisItem, "id" | "timestamp" | "imageUri">,
  ) {
    if (!item) return;
    const newItem: AnalysisItem = {
      ...item,
      ...updated,
    };
    setCurrentAnalysis(newItem);
    await updateInHistory(newItem);
  }

  if (!item) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.simpleHeader, { paddingTop: topPad + 12 }]}>
          <Pressable
            style={({ pressed }) => [styles.backBtn, { opacity: pressed ? 0.6 : 1 }]}
            onPress={() => router.back()}
          >
            <Feather name="arrow-left" size={22} color={colors.foreground} />
          </Pressable>
        </View>
        <View style={styles.emptyContainer}>
          <Feather name="alert-circle" size={40} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            No analysis available
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: bottomPad + 24 }}
        keyboardShouldPersistTaps="handled"
      >
        {item.imageUri ? (
          <View style={styles.imageContainer}>
            <Image source={{ uri: item.imageUri }} style={styles.foodImage} />
            <View style={[styles.imageOverlay, { backgroundColor: "rgba(0,0,0,0.4)" }]}>
              <Pressable
                style={({ pressed }) => [
                  styles.backBtnOverlay,
                  { opacity: pressed ? 0.6 : 1, paddingTop: topPad + 8 },
                ]}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.back();
                }}
              >
                <Feather name="arrow-left" size={22} color="#fff" />
              </Pressable>
            </View>
          </View>
        ) : (
          <View
            style={[
              styles.noImageHeader,
              { paddingTop: topPad + 12, borderBottomColor: colors.border },
            ]}
          >
            <Pressable
              style={({ pressed }) => [styles.backBtn, { opacity: pressed ? 0.6 : 1 }]}
              onPress={() => router.back()}
            >
              <Feather name="arrow-left" size={22} color={colors.foreground} />
            </Pressable>
          </View>
        )}

        <View style={styles.content}>
          <FoodNameRow item={item} onReanalyzed={handleReanalyzed} />

          <Text style={[styles.servingSize, { color: colors.mutedForeground }]}>
            {item.servingSize}
          </Text>
          <Text style={[styles.description, { color: colors.mutedForeground }]}>
            {item.description}
          </Text>

          <VerdictSection item={item} />

          <View
            style={[
              styles.caloriesBox,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.caloriesNum, { color: colors.primary }]}>{item.calories}</Text>
            <Text style={[styles.caloriesUnit, { color: colors.mutedForeground }]}>kcal</Text>
            <Text style={[styles.caloriesLabel, { color: colors.mutedForeground }]}>Calories</Text>
          </View>

          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Macronutrients</Text>
          <View style={styles.nutrientGrid}>
            <NutrientCard label="Total Fat" value={item.totalFat} unit="g" />
            <NutrientCard label="Carbs" value={item.carbs} unit="g" />
            <NutrientCard label="Protein" value={item.protein} unit="g" />
            <NutrientCard label="Fiber" value={item.fiber} unit="g" />
            <NutrientCard
              label="Saturated Fat"
              value={item.saturatedFat}
              unit="g"
              highlight={item.saturatedFat > 10}
            />
          </View>

          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
            Cholesterol Impact
          </Text>
          <View
            style={[
              styles.cholesterolCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <CholesterolBar value={item.cholesterol} limit={DAILY_CHOLESTEROL_LIMIT} />
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.scanAgainBtn,
              { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
            ]}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              router.back();
            }}
          >
            <Feather name="camera" size={18} color="#fff" />
            <Text style={styles.scanAgainText}>Scan Another</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  imageContainer: { height: 280, position: "relative" },
  foodImage: { width: "100%", height: "100%" },
  imageOverlay: { ...StyleSheet.absoluteFillObject },
  backBtnOverlay: { padding: 16, width: 56 },
  noImageHeader: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
  },
  simpleHeader: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  backBtn: { padding: 8 },
  content: { paddingHorizontal: 20, paddingTop: 20 },

  foodNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 4,
  },
  foodName: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
  },
  editBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },

  editContainer: {
    marginBottom: 4,
    gap: 10,
  },
  editInputRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  editInput: {
    flex: 1,
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    padding: 0,
  },
  editHint: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    lineHeight: 16,
  },
  editError: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  reanalyzeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
  },
  reanalyzeBtnText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },

  servingSize: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    marginBottom: 8,
  },
  description: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    lineHeight: 20,
    marginBottom: 20,
  },
  verdictBox: {
    borderRadius: 16,
    padding: 16,
    gap: 8,
    marginBottom: 20,
  },
  verdictRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  verdictLabel: { fontSize: 16, fontFamily: "Inter_700Bold" },
  verdictReason: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 20 },

  caloriesBox: {
    alignItems: "center",
    padding: 20,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 24,
  },
  caloriesNum: { fontSize: 52, fontFamily: "Inter_700Bold", lineHeight: 56 },
  caloriesUnit: { fontSize: 16, fontFamily: "Inter_500Medium", marginTop: 2 },
  caloriesLabel: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 4 },

  sectionTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold", marginBottom: 12 },
  nutrientGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 24,
  },
  nutrientCard: {
    flex: 1,
    minWidth: "29%",
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    gap: 2,
  },
  nutrientValue: { fontSize: 22, fontFamily: "Inter_700Bold" },
  nutrientUnit: { fontSize: 11, fontFamily: "Inter_400Regular" },
  nutrientLabel: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    textAlign: "center",
    marginTop: 2,
  },

  cholesterolCard: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    marginBottom: 24,
  },
  cholesterolSection: { gap: 10 },
  cholesterolHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cholesterolLabel: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  cholesterolValue: { fontSize: 15, fontFamily: "Inter_500Medium" },
  barBg: { height: 10, borderRadius: 5, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 5 },
  barLabels: { flexDirection: "row", justifyContent: "space-between" },
  barLabel: { fontSize: 11, fontFamily: "Inter_400Regular" },

  scanAgainBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 16,
    borderRadius: 16,
    marginBottom: 8,
  },
  scanAgainText: { color: "#fff", fontSize: 16, fontFamily: "Inter_600SemiBold" },

  emptyContainer: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  emptyText: { fontSize: 15, fontFamily: "Inter_400Regular" },
});
