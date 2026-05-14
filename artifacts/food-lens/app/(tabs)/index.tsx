import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { AnalysisItem, useAnalysis } from "@/contexts/AnalysisContext";
import { useColors } from "@/hooks/useColors";

const BASE_URL = `https://${process.env.EXPO_PUBLIC_DOMAIN}`;

function VerdictBadge({ verdict }: { verdict: AnalysisItem["verdict"] }) {
  const colors = useColors();
  const labelMap = { healthy: "Healthy", moderate: "Moderate", unhealthy: "Unhealthy" };
  const colorMap = {
    healthy: { bg: colors.healthyBg as string, text: colors.healthy as string },
    moderate: { bg: colors.moderateBg as string, text: colors.moderate as string },
    unhealthy: { bg: colors.unhealthyBg as string, text: colors.unhealthy as string },
  };
  const c = colorMap[verdict];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text style={[styles.badgeText, { color: c.text }]}>{labelMap[verdict]}</Text>
    </View>
  );
}

function HistoryRow({ item, onPress }: { item: AnalysisItem; onPress: () => void }) {
  const colors = useColors();
  const date = new Date(item.timestamp);
  const dateStr = date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return (
    <Pressable
      style={({ pressed }) => [
        styles.historyRow,
        { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.75 : 1 },
      ]}
      onPress={onPress}
    >
      {item.imageUri ? (
        <Image source={{ uri: item.imageUri }} style={styles.historyThumb} />
      ) : (
        <View
          style={[
            styles.historyThumb,
            { backgroundColor: colors.muted, alignItems: "center", justifyContent: "center" },
          ]}
        >
          <Feather name="package" size={20} color={colors.mutedForeground} />
        </View>
      )}
      <View style={styles.historyInfo}>
        <Text style={[styles.historyFood, { color: colors.foreground }]} numberOfLines={1}>
          {item.foodName}
        </Text>
        <Text style={[styles.historyCalories, { color: colors.mutedForeground }]}>
          {item.calories} kcal · {dateStr}
        </Text>
      </View>
      <VerdictBadge verdict={item.verdict} />
    </Pressable>
  );
}

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { setCurrentAnalysis, addToHistory, history } = useAnalysis();
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.07, duration: 1200, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 1200, useNativeDriver: true }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [pulseAnim]);

  async function analyzeImage(uri: string, base64: string, mimeType: string) {
    setIsAnalyzing(true);
    setError(null);
    try {
      const response = await fetch(`${BASE_URL}/api/food/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: base64, mimeType }),
      });
      if (!response.ok) throw new Error("Analysis failed");
      const data = (await response.json()) as Omit<AnalysisItem, "id" | "timestamp" | "imageUri">;
      const item: AnalysisItem = {
        ...data,
        id: Date.now().toString() + Math.random().toString(36).slice(2, 9),
        timestamp: Date.now(),
        imageUri: uri,
      };
      setCurrentAnalysis(item);
      await addToHistory(item);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.push("/result");
    } catch {
      setError("Could not analyze the image. Please try again.");
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsAnalyzing(false);
    }
  }

  async function handleCamera() {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setError("Camera permission is required to take photos.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.7,
      base64: true,
    });
    if (!result.canceled && result.assets[0]?.base64) {
      const asset = result.assets[0];
      await analyzeImage(asset.uri, asset.base64, asset.mimeType ?? "image/jpeg");
    }
  }

  async function handleGallery() {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError("Photo library permission is required.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.7,
      base64: true,
    });
    if (!result.canceled && result.assets[0]?.base64) {
      const asset = result.assets[0];
      await analyzeImage(asset.uri, asset.base64, asset.mimeType ?? "image/jpeg");
    }
  }

  function handleBarcode() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push("/barcode");
  }

  function openHistoryItem(item: AnalysisItem) {
    setCurrentAnalysis(item);
    router.push("/result");
  }

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: topPad + 12,
            backgroundColor: colors.background,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <View>
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>FoodLens</Text>
          <Text style={[styles.headerSub, { color: colors.mutedForeground }]}>
            Snap. Analyze. Know.
          </Text>
        </View>
        <Pressable
          style={({ pressed }) => [
            styles.historyBtn,
            { backgroundColor: colors.secondary, opacity: pressed ? 0.7 : 1 },
          ]}
          onPress={() => router.push("/history")}
        >
          <Feather name="clock" size={20} color={colors.primary} />
        </Pressable>
      </View>

      <FlatList
        data={history.slice(0, 5)}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: bottomPad + 16,
        }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View>
            <View style={styles.scanSection}>
              <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                <Pressable
                  style={({ pressed }) => [
                    styles.scanButton,
                    {
                      backgroundColor: colors.primary,
                      opacity: isAnalyzing ? 0.7 : pressed ? 0.85 : 1,
                    },
                  ]}
                  onPress={handleCamera}
                  disabled={isAnalyzing}
                >
                  {isAnalyzing ? (
                    <ActivityIndicator color="#fff" size="large" />
                  ) : (
                    <Feather name="camera" size={40} color="#fff" />
                  )}
                </Pressable>
              </Animated.View>

              <Text style={[styles.scanLabel, { color: colors.foreground }]}>
                {isAnalyzing ? "Analyzing your food..." : "Tap to scan food"}
              </Text>

              {!isAnalyzing && (
                <View style={styles.actionRow}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.actionBtn,
                      {
                        backgroundColor: colors.secondary,
                        borderColor: colors.border,
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                    onPress={handleGallery}
                  >
                    <Feather name="image" size={16} color={colors.primary} />
                    <Text style={[styles.actionBtnText, { color: colors.primary }]}>
                      Photo Library
                    </Text>
                  </Pressable>

                  <Pressable
                    style={({ pressed }) => [
                      styles.actionBtn,
                      {
                        backgroundColor: colors.secondary,
                        borderColor: colors.border,
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                    onPress={handleBarcode}
                  >
                    <Feather name="maximize" size={16} color={colors.primary} />
                    <Text style={[styles.actionBtnText, { color: colors.primary }]}>
                      Scan Barcode
                    </Text>
                  </Pressable>
                </View>
              )}

              {error && (
                <View style={[styles.errorBox, { backgroundColor: colors.unhealthyBg as string }]}>
                  <Text style={[styles.errorText, { color: colors.unhealthy as string }]}>
                    {error}
                  </Text>
                </View>
              )}
            </View>

            {history.length > 0 && (
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
                  Recent Scans
                </Text>
                {history.length > 5 && (
                  <Pressable onPress={() => router.push("/history")}>
                    <Text style={[styles.seeAll, { color: colors.primary }]}>See all</Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        }
        renderItem={({ item }) => (
          <HistoryRow item={item} onPress={() => openHistoryItem(item)} />
        )}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Feather name="zap" size={32} color={colors.mutedForeground} />
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              Snap your first meal to get started
            </Text>
          </View>
        }
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: { fontSize: 26, fontFamily: "Inter_700Bold", letterSpacing: -0.5 },
  headerSub: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2 },
  historyBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  scanSection: { alignItems: "center", paddingTop: 36, paddingBottom: 32 },
  scanButton: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#16A34A",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 12,
  },
  scanLabel: { fontSize: 16, fontFamily: "Inter_600SemiBold", marginTop: 20, marginBottom: 16 },
  actionRow: { flexDirection: "row", gap: 10 },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    borderWidth: 1,
  },
  actionBtnText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  errorBox: { marginTop: 16, padding: 12, borderRadius: 10, maxWidth: 300 },
  errorText: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center" },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold" },
  seeAll: { fontSize: 14, fontFamily: "Inter_500Medium" },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  historyThumb: { width: 52, height: 52, borderRadius: 10 },
  historyInfo: { flex: 1, gap: 3 },
  historyFood: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  historyCalories: { fontSize: 13, fontFamily: "Inter_400Regular" },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  emptyContainer: { alignItems: "center", gap: 10, paddingVertical: 24 },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center" },
});
