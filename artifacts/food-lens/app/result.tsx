import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  Linking,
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

function formatChatGPTPrompt(item: AnalysisItem): string {
  const cholPct = Math.round((item.cholesterol / 300) * 100);
  const verdictLabel =
    item.verdict === "healthy"
      ? "Healthy"
      : item.verdict === "moderate"
        ? "Moderate impact"
        : "High impact";

  return `I've analysed a meal using FoodLens. Here are the full details:

🍽️ ${item.foodName}
${item.description}

Serving size: ${item.servingSize}

Nutritional breakdown:
• Calories: ${item.calories} kcal
• Total Fat: ${item.totalFat} g
• Saturated Fat: ${item.saturatedFat} g
• Cholesterol: ${item.cholesterol} mg (${cholPct}% of the 300 mg daily limit)
• Carbohydrates: ${item.carbs} g
• Protein: ${item.protein} g
• Fiber: ${item.fiber} g

Health verdict: ${verdictLabel}
${item.verdictReason}

Please help me understand how this meal affects my cholesterol and heart health. Can you suggest specific ingredient swaps or portion changes that would meaningfully reduce the cholesterol and saturated fat content while keeping the meal satisfying?`;
}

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

function FoodHeader({
  item,
  onReanalyzed,
}: {
  item: AnalysisItem;
  onReanalyzed: (updated: Omit<AnalysisItem, "id" | "timestamp" | "imageUri">) => void;
}) {
  const colors = useColors();

  // Food name editing
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameText, setNameText] = useState(item.foodName);
  const nameInputRef = useRef<TextInput>(null);

  // Description (quantities) editing
  const [isEditingDesc, setIsEditingDesc] = useState(false);
  const [descText, setDescText] = useState(item.description);
  const descInputRef = useRef<TextInput>(null);

  const [isReanalyzing, setIsReanalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync when item changes (after re-analysis)
  useEffect(() => {
    setNameText(item.foodName);
    setDescText(item.description);
  }, [item.foodName, item.description]);

  async function reanalyze(foodDescription: string) {
    setIsReanalyzing(true);
    setError(null);
    try {
      const response = await fetch(`${BASE_URL}/api/food/reanalyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ foodDescription }),
      });
      if (!response.ok) throw new Error("Re-analysis failed");
      const data = (await response.json()) as Omit<AnalysisItem, "id" | "timestamp" | "imageUri">;
      setIsEditingName(false);
      setIsEditingDesc(false);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onReanalyzed(data);
    } catch {
      setError("Re-analysis failed. Please try again.");
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsReanalyzing(false);
    }
  }

  async function handleNameReanalyze() {
    const trimmed = nameText.trim();
    if (!trimmed) return;
    if (trimmed === item.foodName) { setIsEditingName(false); return; }
    await reanalyze(trimmed);
  }

  async function handleDescReanalyze() {
    const trimmed = descText.trim();
    if (!trimmed) return;
    if (trimmed === item.description) { setIsEditingDesc(false); return; }
    // Send food name + adjusted description so AI has full context
    await reanalyze(`${nameText.trim()}: ${trimmed}`);
  }

  return (
    <View style={styles.foodHeader}>
      {/* Food name row */}
      {isEditingName ? (
        <View style={styles.editBlock}>
          <View style={[styles.editInputRow, { borderColor: colors.primary, backgroundColor: colors.card }]}>
            <TextInput
              ref={nameInputRef}
              value={nameText}
              onChangeText={setNameText}
              style={[styles.nameInput, { color: colors.foreground }]}
              placeholderTextColor={colors.mutedForeground}
              placeholder="Food name..."
              returnKeyType="done"
              onSubmitEditing={handleNameReanalyze}
              editable={!isReanalyzing}
              autoCapitalize="words"
            />
            {!isReanalyzing && (
              <Pressable
                onPress={() => { setIsEditingName(false); setNameText(item.foodName); setError(null); }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Feather name="x" size={18} color={colors.mutedForeground} />
              </Pressable>
            )}
          </View>
          {error && <Text style={[styles.editError, { color: colors.unhealthy as string }]}>{error}</Text>}
          <ReanalyzeButton onPress={handleNameReanalyze} isReanalyzing={isReanalyzing} label="Re-analyze with new name" colors={colors} />
        </View>
      ) : (
        <View style={styles.foodNameRow}>
          <Text style={[styles.foodName, { color: colors.foreground, flex: 1 }]}>
            {item.foodName}
          </Text>
          <Pressable
            style={({ pressed }) => [styles.editIconBtn, { backgroundColor: colors.secondary, opacity: pressed ? 0.6 : 1 }]}
            onPress={() => {
              setNameText(item.foodName);
              setIsEditingName(true);
              setError(null);
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setTimeout(() => nameInputRef.current?.focus(), 50);
            }}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          >
            <Feather name="edit-2" size={13} color={colors.primary} />
          </Pressable>
        </View>
      )}

      <Text style={[styles.servingSize, { color: colors.mutedForeground }]}>{item.servingSize}</Text>

      {/* Description / quantities editor */}
      {isEditingDesc ? (
        <View style={[styles.editBlock, { marginTop: 4 }]}>
          <View
            style={[
              styles.descInputContainer,
              { borderColor: colors.primary, backgroundColor: colors.card },
            ]}
          >
            <TextInput
              ref={descInputRef}
              value={descText}
              onChangeText={setDescText}
              style={[styles.descInput, { color: colors.foreground }]}
              placeholderTextColor={colors.mutedForeground}
              placeholder="Describe ingredients with quantities..."
              multiline
              textAlignVertical="top"
              editable={!isReanalyzing}
              autoCapitalize="sentences"
            />
            {!isReanalyzing && (
              <Pressable
                style={styles.descCancelBtn}
                onPress={() => { setIsEditingDesc(false); setDescText(item.description); setError(null); }}
                hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
              >
                <Feather name="x" size={16} color={colors.mutedForeground} />
              </Pressable>
            )}
          </View>
          <Text style={[styles.editHint, { color: colors.mutedForeground }]}>
            Adjust quantities or swap ingredients — tap Re-analyze to recalculate all nutrition values
          </Text>
          {error && <Text style={[styles.editError, { color: colors.unhealthy as string }]}>{error}</Text>}
          <ReanalyzeButton onPress={handleDescReanalyze} isReanalyzing={isReanalyzing} label="Re-analyze with updated quantities" colors={colors} />
        </View>
      ) : (
        <Pressable
          style={({ pressed }) => [
            styles.descBlock,
            { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.8 : 1 },
          ]}
          onPress={() => {
            setDescText(item.description);
            setIsEditingDesc(true);
            setError(null);
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setTimeout(() => descInputRef.current?.focus(), 50);
          }}
        >
          <View style={styles.descBlockInner}>
            <Text style={[styles.description, { color: colors.foreground, flex: 1 }]}>
              {item.description}
            </Text>
            <Feather name="edit-2" size={13} color={colors.primary} style={{ marginTop: 2 }} />
          </View>
          <Text style={[styles.descTapHint, { color: colors.primary }]}>
            Tap to adjust quantities &amp; recalculate
          </Text>
        </Pressable>
      )}
    </View>
  );
}

function ReanalyzeButton({
  onPress,
  isReanalyzing,
  label,
  colors,
}: {
  onPress: () => void;
  isReanalyzing: boolean;
  label: string;
  colors: ReturnType<typeof import("@/hooks/useColors").useColors>;
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.reanalyzeBtn,
        {
          backgroundColor: isReanalyzing ? colors.muted : colors.primary,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
      onPress={onPress}
      disabled={isReanalyzing}
    >
      {isReanalyzing ? (
        <>
          <ActivityIndicator size="small" color="#fff" />
          <Text style={styles.reanalyzeBtnText}>Re-analyzing...</Text>
        </>
      ) : (
        <>
          <Feather name="refresh-cw" size={15} color="#fff" />
          <Text style={styles.reanalyzeBtnText}>{label}</Text>
        </>
      )}
    </Pressable>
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
  const [chatGPTBanner, setChatGPTBanner] = useState(false);

  async function openInChatGPT() {
    if (!item) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const prompt = formatChatGPTPrompt(item);
    await Clipboard.setStringAsync(prompt);
    setChatGPTBanner(true);
    setTimeout(() => setChatGPTBanner(false), 5000);
    const appUrl = "chatgpt://";
    const canOpen = await Linking.canOpenURL(appUrl).catch(() => false);
    if (canOpen) {
      await Linking.openURL(appUrl);
    } else {
      await Linking.openURL("https://chatgpt.com");
    }
  }

  async function handleReanalyzed(
    updated: Omit<AnalysisItem, "id" | "timestamp" | "imageUri">,
  ) {
    if (!item) return;
    const newItem: AnalysisItem = { ...item, ...updated };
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
          <FoodHeader item={item} onReanalyzed={handleReanalyzed} />

          <VerdictSection item={item} />

          <View
            style={[styles.caloriesBox, { backgroundColor: colors.card, borderColor: colors.border }]}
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
            style={[styles.cholesterolCard, { backgroundColor: colors.card, borderColor: colors.border }]}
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

          <Pressable
            style={({ pressed }) => [
              styles.chatGPTBtn,
              { borderColor: colors.border, backgroundColor: colors.card, opacity: pressed ? 0.75 : 1 },
            ]}
            onPress={openInChatGPT}
          >
            <View style={styles.chatGPTIcon}>
              <Text style={styles.chatGPTEmoji}>✦</Text>
            </View>
            <Text style={[styles.chatGPTText, { color: colors.foreground }]}>
              Continue in ChatGPT
            </Text>
            <Feather name="external-link" size={15} color={colors.mutedForeground} />
          </Pressable>

          {chatGPTBanner && (
            <View style={[styles.banner, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Feather name="clipboard" size={16} color={colors.primary} />
              <Text style={[styles.bannerText, { color: colors.foreground }]}>
                Analysis copied!{"\n"}
                <Text style={{ color: colors.mutedForeground, fontFamily: "Inter_400Regular" }}>
                  Paste it into the ChatGPT message box to start the conversation
                </Text>
              </Text>
            </View>
          )}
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

  foodHeader: { marginBottom: 20, gap: 6 },

  foodNameRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  foodName: { fontSize: 26, fontFamily: "Inter_700Bold", letterSpacing: -0.5 },
  editIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  servingSize: { fontSize: 13, fontFamily: "Inter_500Medium" },

  descBlock: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 8,
  },
  descBlockInner: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  description: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    lineHeight: 21,
  },
  descTapHint: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
  },

  editBlock: { gap: 10 },
  editInputRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  nameInput: {
    flex: 1,
    fontSize: 20,
    fontFamily: "Inter_600SemiBold",
    padding: 0,
  },
  descInputContainer: {
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 14,
    minHeight: 120,
    position: "relative",
  },
  descInput: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    lineHeight: 21,
    minHeight: 100,
    padding: 0,
    paddingRight: 24,
  },
  descCancelBtn: {
    position: "absolute",
    top: 12,
    right: 12,
  },
  editHint: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    lineHeight: 17,
  },
  editError: { fontSize: 12, fontFamily: "Inter_400Regular" },
  reanalyzeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
  },
  reanalyzeBtnText: { color: "#fff", fontSize: 14, fontFamily: "Inter_600SemiBold" },

  verdictBox: { borderRadius: 16, padding: 16, gap: 8, marginBottom: 20 },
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
  nutrientGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 24 },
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
  nutrientLabel: { fontSize: 11, fontFamily: "Inter_500Medium", textAlign: "center", marginTop: 2 },

  cholesterolCard: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    marginBottom: 24,
  },
  cholesterolSection: { gap: 10 },
  cholesterolHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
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

  chatGPTBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 10,
    marginBottom: 8,
  },
  chatGPTIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: "#10a37f",
    alignItems: "center",
    justifyContent: "center",
  },
  chatGPTEmoji: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "bold",
  },
  chatGPTText: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 4,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    lineHeight: 19,
  },
});
