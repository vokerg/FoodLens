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

import { AnalysisItem, Ingredient, useAnalysis } from "@/contexts/AnalysisContext";
import { useColors } from "@/hooks/useColors";
import { getLang, useT } from "@/utils/i18n";

const DAILY_CHOLESTEROL_LIMIT = 300;
const BASE_URL = `https://${process.env.EXPO_PUBLIC_DOMAIN}`;

function formatChatGPTPrompt(item: AnalysisItem): string {
  const cholPct = Math.round((item.cholesterol / 300) * 100);
  const verdictLabel =
    item.verdict === "healthy" ? "Healthy" : item.verdict === "moderate" ? "Moderate" : "High impact";
  return `I've analysed a meal using FoodLens. Here are the full details:\n\n🍽️ ${item.foodName}\n${item.description}\n\nServing size: ${item.servingSize}\n\nNutritional breakdown:\n• Calories: ${item.calories} kcal\n• Total Fat: ${item.totalFat} g\n• Saturated Fat: ${item.saturatedFat} g\n• Cholesterol: ${item.cholesterol} mg (${cholPct}% of the 300 mg daily limit)\n• Carbohydrates: ${item.carbs} g\n• Protein: ${item.protein} g\n• Fiber: ${item.fiber} g\n\nHealth verdict: ${verdictLabel}\n${item.verdictReason}\n\nPlease help me understand how this meal affects my cholesterol and heart health. Can you suggest specific ingredient swaps or portion changes that would reduce the cholesterol and saturated fat while keeping the meal satisfying?`;
}

function NutrientCard({ label, value, unit, highlight }: { label: string; value: number; unit: string; highlight?: boolean }) {
  const colors = useColors();
  return (
    <View style={[styles.nutrientCard, { backgroundColor: highlight ? (colors.moderateBg as string) : colors.card, borderColor: highlight ? (colors.moderate as string) : colors.border }]}>
      <Text style={[styles.nutrientValue, { color: highlight ? (colors.moderate as string) : colors.foreground }]}>{value}</Text>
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
    Animated.timing(barAnim, { toValue: pct, duration: 900, delay: 200, useNativeDriver: false }).start();
  }, [barAnim, pct]);
  const barColor = pct < 0.33 ? (colors.healthy as string) : pct < 0.67 ? (colors.moderate as string) : (colors.unhealthy as string);
  const t = useT();
  return (
    <View style={styles.cholesterolSection}>
      <View style={styles.cholesterolHeader}>
        <Text style={[styles.cholesterolLabel, { color: colors.foreground }]}>{t.cholesterol}</Text>
        <Text style={[styles.cholesterolValue, { color: colors.foreground }]}>
          <Text style={{ fontFamily: "Inter_700Bold", fontSize: 20 }}>{value}</Text>
          <Text style={{ color: colors.mutedForeground, fontSize: 13 }}> mg</Text>
        </Text>
      </View>
      <View style={[styles.barBg, { backgroundColor: colors.muted }]}>
        <Animated.View style={[styles.barFill, { backgroundColor: barColor, width: barAnim.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }]} />
      </View>
      <View style={styles.barLabels}>
        <Text style={[styles.barLabel, { color: colors.mutedForeground }]}>0 mg</Text>
        <Text style={[styles.barLabel, { color: colors.mutedForeground }]}>{limit} {t.dailyLimit}</Text>
      </View>
    </View>
  );
}

function VerdictSection({ item }: { item: AnalysisItem }) {
  const colors = useColors();
  const t = useT();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();
  }, [fadeAnim, item.verdict]);
  const verdictConfig = {
    healthy: { icon: "check-circle" as const, label: t.healthyChoice, bg: colors.healthyBg as string, color: colors.healthy as string },
    moderate: { icon: "alert-circle" as const, label: t.moderateImpact, bg: colors.moderateBg as string, color: colors.moderate as string },
    unhealthy: { icon: "x-circle" as const, label: t.highImpact, bg: colors.unhealthyBg as string, color: colors.unhealthy as string },
  };
  const config = verdictConfig[item.verdict];
  return (
    <Animated.View style={[styles.verdictBox, { backgroundColor: config.bg, opacity: fadeAnim }]}>
      <View style={styles.verdictRow}>
        <Feather name={config.icon} size={24} color={config.color} />
        <Text style={[styles.verdictLabel, { color: config.color }]}>{config.label}</Text>
      </View>
      <Text style={[styles.verdictReason, { color: colors.foreground }]}>{item.verdictReason}</Text>
    </Animated.View>
  );
}

function IngredientRow({
  ingredient,
  isLast,
  onChange,
}: {
  ingredient: Ingredient;
  isLast: boolean;
  onChange: (updated: Ingredient) => void;
}) {
  const colors = useColors();
  const [nameText, setNameText] = useState(ingredient.name);
  const [qtyText, setQtyText] = useState(String(ingredient.quantity));
  const [qtyFocused, setQtyFocused] = useState(false);

  useEffect(() => {
    setNameText(ingredient.name);
    setQtyText(String(ingredient.quantity));
  }, [ingredient.name, ingredient.quantity]);

  return (
    <View style={[styles.ingRow, !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
      <TextInput
        value={nameText}
        onChangeText={(v) => {
          setNameText(v);
          onChange({ ...ingredient, name: v });
        }}
        style={[styles.ingName, { color: colors.foreground }]}
        placeholderTextColor={colors.mutedForeground}
        returnKeyType="done"
        autoCapitalize="sentences"
      />
      <View style={styles.ingRight}>
        <View style={[styles.ingQtyPill, { backgroundColor: qtyFocused ? (colors.primary + "18") : colors.secondary, borderColor: qtyFocused ? colors.primary : colors.border }]}>
          <TextInput
            value={qtyText}
            onChangeText={(v) => {
              setQtyText(v);
              const n = parseFloat(v.replace(",", "."));
              if (!isNaN(n) && n > 0) onChange({ ...ingredient, quantity: n });
            }}
            onFocus={() => setQtyFocused(true)}
            onBlur={() => setQtyFocused(false)}
            keyboardType="decimal-pad"
            selectTextOnFocus
            style={[styles.ingQtyInput, { color: qtyFocused ? colors.primary : colors.foreground }]}
            returnKeyType="done"
          />
        </View>
        <Text style={[styles.ingUnit, { color: colors.mutedForeground }]}>{ingredient.unit}</Text>
      </View>
    </View>
  );
}

function IngredientsEditor({
  item,
  onReanalyzed,
}: {
  item: AnalysisItem;
  onReanalyzed: (updated: Omit<AnalysisItem, "id" | "timestamp" | "imageUri">) => void;
}) {
  const colors = useColors();
  const t = useT();
  const originalIngredients = item.ingredients ?? [];
  const [localIngredients, setLocalIngredients] = useState<Ingredient[]>(originalIngredients);
  const [hasChanges, setHasChanges] = useState(false);
  const [isReanalyzing, setIsReanalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLocalIngredients(item.ingredients ?? []);
    setHasChanges(false);
    setError(null);
  }, [item.ingredients]);

  function handleChange(index: number, updated: Ingredient) {
    const next = localIngredients.map((ing, i) => (i === index ? updated : ing));
    setLocalIngredients(next);
    setHasChanges(true);
  }

  function handleCancel() {
    setLocalIngredients(item.ingredients ?? []);
    setHasChanges(false);
    setError(null);
  }

  async function handleRecalculate() {
    setIsReanalyzing(true);
    setError(null);
    try {
      const response = await fetch(`${BASE_URL}/api/food/reanalyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          foodDescription: item.foodName,
          ingredients: localIngredients,
          language: getLang(),
        }),
      });
      if (!response.ok) throw new Error("failed");
      const data = (await response.json()) as Omit<AnalysisItem, "id" | "timestamp" | "imageUri">;
      setHasChanges(false);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onReanalyzed(data);
    } catch {
      setError(t.reanalyzeFailed);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsReanalyzing(false);
    }
  }

  if (originalIngredients.length === 0) return null;

  return (
    <View style={styles.ingSection}>
      <View style={styles.ingHeader}>
        <Text style={[styles.ingTitle, { color: colors.foreground }]}>{t.ingredients}</Text>
        <Text style={[styles.ingHint, { color: colors.primary }]}>{t.adjustHint}</Text>
      </View>

      <View style={[styles.ingCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {localIngredients.map((ing, i) => (
          <IngredientRow
            key={i}
            ingredient={ing}
            isLast={i === localIngredients.length - 1}
            onChange={(updated) => handleChange(i, updated)}
          />
        ))}
      </View>

      {error && <Text style={[styles.ingError, { color: colors.unhealthy as string }]}>{error}</Text>}

      {hasChanges && (
        <View style={styles.ingActions}>
          <Pressable
            style={({ pressed }) => [styles.cancelBtn, { borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}
            onPress={handleCancel}
            disabled={isReanalyzing}
          >
            <Text style={[styles.cancelBtnText, { color: colors.mutedForeground }]}>{t.cancelChanges}</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.recalcBtn, { backgroundColor: isReanalyzing ? colors.muted : colors.primary, opacity: pressed ? 0.85 : 1, flex: 1 }]}
            onPress={handleRecalculate}
            disabled={isReanalyzing}
          >
            {isReanalyzing ? (
              <>
                <ActivityIndicator size="small" color="#fff" />
                <Text style={styles.recalcBtnText}>{t.reanalyzing}</Text>
              </>
            ) : (
              <>
                <Feather name="refresh-cw" size={15} color="#fff" />
                <Text style={styles.recalcBtnText}>{t.recalculate}</Text>
              </>
            )}
          </Pressable>
        </View>
      )}
    </View>
  );
}

function FoodNameHeader({
  item,
  onReanalyzed,
}: {
  item: AnalysisItem;
  onReanalyzed: (updated: Omit<AnalysisItem, "id" | "timestamp" | "imageUri">) => void;
}) {
  const colors = useColors();
  const t = useT();
  const [isEditing, setIsEditing] = useState(false);
  const [nameText, setNameText] = useState(item.foodName);
  const [isReanalyzing, setIsReanalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<TextInput>(null);

  useEffect(() => { setNameText(item.foodName); }, [item.foodName]);

  async function handleConfirm() {
    const trimmed = nameText.trim();
    if (!trimmed || trimmed === item.foodName) { setIsEditing(false); return; }
    setIsReanalyzing(true);
    setError(null);
    try {
      const response = await fetch(`${BASE_URL}/api/food/reanalyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ foodDescription: trimmed, language: getLang() }),
      });
      if (!response.ok) throw new Error("failed");
      const data = (await response.json()) as Omit<AnalysisItem, "id" | "timestamp" | "imageUri">;
      setIsEditing(false);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onReanalyzed(data);
    } catch {
      setError(t.reanalyzeFailed);
    } finally {
      setIsReanalyzing(false);
    }
  }

  if (isEditing) {
    return (
      <View style={styles.nameEditBlock}>
        <View style={[styles.nameInputRow, { borderColor: colors.primary, backgroundColor: colors.card }]}>
          <TextInput
            ref={inputRef}
            value={nameText}
            onChangeText={setNameText}
            style={[styles.nameInput, { color: colors.foreground }]}
            placeholder={t.foodNamePlaceholder}
            placeholderTextColor={colors.mutedForeground}
            returnKeyType="done"
            onSubmitEditing={handleConfirm}
            editable={!isReanalyzing}
            autoCapitalize="sentences"
          />
          {!isReanalyzing && (
            <Pressable onPress={() => { setIsEditing(false); setNameText(item.foodName); setError(null); }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Feather name="x" size={18} color={colors.mutedForeground} />
            </Pressable>
          )}
        </View>
        {error && <Text style={[styles.nameError, { color: colors.unhealthy as string }]}>{error}</Text>}
        <Pressable
          style={({ pressed }) => [styles.nameReanalyzeBtn, { backgroundColor: isReanalyzing ? colors.muted : colors.primary, opacity: pressed ? 0.85 : 1 }]}
          onPress={handleConfirm}
          disabled={isReanalyzing}
        >
          {isReanalyzing
            ? <><ActivityIndicator size="small" color="#fff" /><Text style={styles.recalcBtnText}>{t.reanalyzing}</Text></>
            : <><Feather name="refresh-cw" size={15} color="#fff" /><Text style={styles.recalcBtnText}>{t.reanalyzeName}</Text></>
          }
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.nameRow}>
      <Text style={[styles.foodName, { color: colors.foreground, flex: 1 }]}>{item.foodName}</Text>
      <Pressable
        style={({ pressed }) => [styles.editIconBtn, { backgroundColor: colors.secondary, opacity: pressed ? 0.6 : 1 }]}
        onPress={() => { setNameText(item.foodName); setIsEditing(true); setError(null); void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setTimeout(() => inputRef.current?.focus(), 50); }}
        hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
      >
        <Feather name="edit-2" size={13} color={colors.primary} />
      </Pressable>
    </View>
  );
}

export default function ResultScreen() {
  const colors = useColors();
  const t = useT();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { currentAnalysis, setCurrentAnalysis, updateInHistory } = useAnalysis();
  const [chatGPTBanner, setChatGPTBanner] = useState(false);

  const item = currentAnalysis;
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  async function openInChatGPT() {
    if (!item) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await Clipboard.setStringAsync(formatChatGPTPrompt(item));
    setChatGPTBanner(true);
    setTimeout(() => setChatGPTBanner(false), 5000);
    const canOpen = await Linking.canOpenURL("chatgpt://").catch(() => false);
    if (canOpen) await Linking.openURL("chatgpt://");
    else await Linking.openURL("https://chatgpt.com");
  }

  async function handleReanalyzed(updated: Omit<AnalysisItem, "id" | "timestamp" | "imageUri">) {
    if (!item) return;
    const newItem: AnalysisItem = { ...item, ...updated };
    setCurrentAnalysis(newItem);
    await updateInHistory(newItem);
  }

  if (!item) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.simpleHeader, { paddingTop: topPad + 12 }]}>
          <Pressable style={({ pressed }) => [styles.backBtn, { opacity: pressed ? 0.6 : 1 }]} onPress={() => router.back()}>
            <Feather name="arrow-left" size={22} color={colors.foreground} />
          </Pressable>
        </View>
        <View style={styles.emptyContainer}>
          <Feather name="alert-circle" size={40} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>{t.noAnalysis}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: bottomPad + 24 }} keyboardShouldPersistTaps="handled">
        {item.imageUri ? (
          <View style={styles.imageContainer}>
            <Image source={{ uri: item.imageUri }} style={styles.foodImage} />
            <View style={[styles.imageOverlay, { backgroundColor: "rgba(0,0,0,0.4)" }]}>
              <Pressable
                style={({ pressed }) => [styles.backBtnOverlay, { opacity: pressed ? 0.6 : 1, paddingTop: topPad + 8 }]}
                onPress={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}
              >
                <Feather name="arrow-left" size={22} color="#fff" />
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={[styles.noImageHeader, { paddingTop: topPad + 12, borderBottomColor: colors.border }]}>
            <Pressable style={({ pressed }) => [styles.backBtn, { opacity: pressed ? 0.6 : 1 }]} onPress={() => router.back()}>
              <Feather name="arrow-left" size={22} color={colors.foreground} />
            </Pressable>
          </View>
        )}

        <View style={styles.content}>
          <FoodNameHeader item={item} onReanalyzed={handleReanalyzed} />
          <Text style={[styles.servingSize, { color: colors.mutedForeground }]}>{item.servingSize}</Text>

          <IngredientsEditor item={item} onReanalyzed={handleReanalyzed} />

          <VerdictSection item={item} />

          <View style={[styles.caloriesBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.caloriesNum, { color: colors.primary }]}>{item.calories}</Text>
            <Text style={[styles.caloriesUnit, { color: colors.mutedForeground }]}>kcal</Text>
            <Text style={[styles.caloriesLabel, { color: colors.mutedForeground }]}>{t.calories}</Text>
          </View>

          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>{t.macronutrients}</Text>
          <View style={styles.nutrientGrid}>
            <NutrientCard label={t.totalFat} value={item.totalFat} unit="g" />
            <NutrientCard label={t.carbs} value={item.carbs} unit="g" />
            <NutrientCard label={t.protein} value={item.protein} unit="g" />
            <NutrientCard label={t.fiber} value={item.fiber} unit="g" />
            <NutrientCard label={t.saturatedFat} value={item.saturatedFat} unit="g" highlight={item.saturatedFat > 10} />
          </View>

          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>{t.cholesterolImpact}</Text>
          <View style={[styles.cholesterolCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <CholesterolBar value={item.cholesterol} limit={DAILY_CHOLESTEROL_LIMIT} />
          </View>

          <Pressable
            style={({ pressed }) => [styles.scanAgainBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}
            onPress={() => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); router.back(); }}
          >
            <Feather name="camera" size={18} color="#fff" />
            <Text style={styles.scanAgainText}>{t.scanAnother}</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [styles.chatGPTBtn, { borderColor: colors.border, backgroundColor: colors.card, opacity: pressed ? 0.75 : 1 }]}
            onPress={openInChatGPT}
          >
            <View style={styles.chatGPTIcon}><Text style={styles.chatGPTEmoji}>✦</Text></View>
            <Text style={[styles.chatGPTText, { color: colors.foreground }]}>{t.continueInChatGPT}</Text>
            <Feather name="external-link" size={15} color={colors.mutedForeground} />
          </Pressable>

          {chatGPTBanner && (
            <View style={[styles.banner, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Feather name="clipboard" size={16} color={colors.primary} />
              <Text style={[styles.bannerText, { color: colors.foreground }]}>
                {t.analysisCopied}{"\n"}
                <Text style={{ color: colors.mutedForeground, fontFamily: "Inter_400Regular" }}>{t.pasteInChatGPT}</Text>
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
  noImageHeader: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", alignItems: "center" },
  simpleHeader: { paddingHorizontal: 16, paddingBottom: 12, flexDirection: "row", alignItems: "center" },
  backBtn: { padding: 8 },
  content: { paddingHorizontal: 20, paddingTop: 20, gap: 0 },

  // Food name
  nameRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 4 },
  foodName: { fontSize: 26, fontFamily: "Inter_700Bold", letterSpacing: -0.5 },
  editIconBtn: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  servingSize: { fontSize: 13, fontFamily: "Inter_500Medium", marginBottom: 16 },

  nameEditBlock: { gap: 10, marginBottom: 4 },
  nameInputRow: { flexDirection: "row", alignItems: "center", borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, gap: 8 },
  nameInput: { flex: 1, fontSize: 20, fontFamily: "Inter_600SemiBold", padding: 0 },
  nameError: { fontSize: 12, fontFamily: "Inter_400Regular" },
  nameReanalyzeBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 13, borderRadius: 14 },

  // Ingredients
  ingSection: { marginBottom: 20, gap: 10 },
  ingHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  ingTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold" },
  ingHint: { fontSize: 12, fontFamily: "Inter_500Medium" },
  ingCard: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  ingRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 10, gap: 8 },
  ingName: { flex: 1, fontSize: 14, fontFamily: "Inter_400Regular", padding: 0 },
  ingRight: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0 },
  ingQtyPill: { borderWidth: 1, borderRadius: 8, minWidth: 52, paddingHorizontal: 8, paddingVertical: 4, alignItems: "center" },
  ingQtyInput: { fontSize: 15, fontFamily: "Inter_600SemiBold", textAlign: "center", padding: 0, minWidth: 36 },
  ingUnit: { fontSize: 13, fontFamily: "Inter_400Regular", minWidth: 22 },
  ingError: { fontSize: 12, fontFamily: "Inter_400Regular" },
  ingActions: { flexDirection: "row", gap: 10 },
  cancelBtn: { borderWidth: 1, borderRadius: 14, paddingVertical: 13, paddingHorizontal: 16, alignItems: "center", justifyContent: "center" },
  cancelBtnText: { fontSize: 14, fontFamily: "Inter_500Medium" },
  recalcBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 13, borderRadius: 14 },
  recalcBtnText: { color: "#fff", fontSize: 14, fontFamily: "Inter_600SemiBold" },

  // Verdict
  verdictBox: { borderRadius: 16, padding: 16, gap: 8, marginBottom: 20 },
  verdictRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  verdictLabel: { fontSize: 16, fontFamily: "Inter_700Bold" },
  verdictReason: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 20 },

  // Calories
  caloriesBox: { alignItems: "center", padding: 20, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, marginBottom: 24 },
  caloriesNum: { fontSize: 52, fontFamily: "Inter_700Bold", lineHeight: 56 },
  caloriesUnit: { fontSize: 16, fontFamily: "Inter_500Medium", marginTop: 2 },
  caloriesLabel: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 4 },

  // Macros
  sectionTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold", marginBottom: 12 },
  nutrientGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 24 },
  nutrientCard: { flex: 1, minWidth: "29%", padding: 14, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, alignItems: "center", gap: 2 },
  nutrientValue: { fontSize: 22, fontFamily: "Inter_700Bold" },
  nutrientUnit: { fontSize: 11, fontFamily: "Inter_400Regular" },
  nutrientLabel: { fontSize: 11, fontFamily: "Inter_500Medium", textAlign: "center", marginTop: 2 },

  // Cholesterol
  cholesterolCard: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 16, marginBottom: 24 },
  cholesterolSection: { gap: 10 },
  cholesterolHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cholesterolLabel: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  cholesterolValue: { fontSize: 15, fontFamily: "Inter_500Medium" },
  barBg: { height: 10, borderRadius: 5, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 5 },
  barLabels: { flexDirection: "row", justifyContent: "space-between" },
  barLabel: { fontSize: 11, fontFamily: "Inter_400Regular" },

  // Buttons
  scanAgainBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingVertical: 16, borderRadius: 16, marginBottom: 10 },
  scanAgainText: { color: "#fff", fontSize: 16, fontFamily: "Inter_600SemiBold" },
  chatGPTBtn: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, marginBottom: 10 },
  chatGPTIcon: { width: 28, height: 28, borderRadius: 8, backgroundColor: "#10a37f", alignItems: "center", justifyContent: "center" },
  chatGPTEmoji: { color: "#fff", fontSize: 14, fontWeight: "bold" },
  chatGPTText: { flex: 1, fontSize: 15, fontFamily: "Inter_600SemiBold" },
  banner: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 14, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, marginBottom: 4 },
  bannerText: { flex: 1, fontSize: 13, fontFamily: "Inter_600SemiBold", lineHeight: 19 },

  emptyContainer: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  emptyText: { fontSize: 15, fontFamily: "Inter_400Regular" },
});
