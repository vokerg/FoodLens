import { useRouter } from "expo-router";
import React, { useMemo, useRef, useEffect } from "react";
import {
  Animated,
  FlatList,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { AnalysisItem, useAnalysis } from "@/contexts/AnalysisContext";
import { useColors } from "@/hooks/useColors";

const DAILY_LIMITS = {
  calories: 2000,
  totalFat: 78,
  saturatedFat: 20,
  cholesterol: 300,
  carbs: 275,
  protein: 50,
  fiber: 28,
};

type NutrientKey = keyof typeof DAILY_LIMITS;

const NUTRIENT_LABELS: Record<NutrientKey, string> = {
  calories: "Calories",
  totalFat: "Total Fat",
  saturatedFat: "Saturated Fat",
  cholesterol: "Cholesterol",
  carbs: "Carbohydrates",
  protein: "Protein",
  fiber: "Fiber",
};

const NUTRIENT_UNITS: Record<NutrientKey, string> = {
  calories: "kcal",
  totalFat: "g",
  saturatedFat: "g",
  cholesterol: "mg",
  carbs: "g",
  protein: "g",
  fiber: "g",
};

function isToday(timestamp: number): boolean {
  const d = new Date(timestamp);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function AnimatedBar({
  value,
  limit,
  color,
}: {
  value: number;
  limit: number;
  color: string;
}) {
  const colors = useColors();
  const pct = Math.min(value / limit, 1);
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: pct,
      duration: 700,
      useNativeDriver: false,
    }).start();
  }, [anim, pct]);

  return (
    <View style={[styles.barBg, { backgroundColor: colors.muted }]}>
      <Animated.View
        style={[
          styles.barFill,
          {
            backgroundColor: color,
            width: anim.interpolate({
              inputRange: [0, 1],
              outputRange: ["0%", "100%"],
            }),
          },
        ]}
      />
    </View>
  );
}

function NutrientRow({
  nutrient,
  value,
  limit,
}: {
  nutrient: NutrientKey;
  value: number;
  limit: number;
}) {
  const colors = useColors();
  const pct = value / limit;
  const over = pct > 1;
  const barColor =
    pct < 0.6
      ? (colors.healthy as string)
      : pct < 0.85
        ? (colors.moderate as string)
        : (colors.unhealthy as string);

  return (
    <View style={styles.nutrientRow}>
      <View style={styles.nutrientMeta}>
        <Text style={[styles.nutrientName, { color: colors.foreground }]}>
          {NUTRIENT_LABELS[nutrient]}
        </Text>
        <Text
          style={[
            styles.nutrientNumbers,
            { color: over ? (colors.unhealthy as string) : colors.mutedForeground },
          ]}
        >
          {Math.round(value)}
          <Text style={{ fontSize: 11 }}> / {limit} {NUTRIENT_UNITS[nutrient]}</Text>
          {over && (
            <Text style={{ fontSize: 11, color: colors.unhealthy as string }}> · over limit</Text>
          )}
        </Text>
      </View>
      <AnimatedBar value={value} limit={limit} color={barColor} />
    </View>
  );
}

function MealCard({
  item,
  onPress,
}: {
  item: AnalysisItem;
  onPress: () => void;
}) {
  const colors = useColors();
  const time = new Date(item.timestamp).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
  const verdictColor = {
    healthy: colors.healthy as string,
    moderate: colors.moderate as string,
    unhealthy: colors.unhealthy as string,
  }[item.verdict];

  return (
    <Pressable
      style={({ pressed }) => [
        styles.mealCard,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
      onPress={onPress}
    >
      {item.imageUri ? (
        <Image source={{ uri: item.imageUri }} style={styles.mealThumb} />
      ) : (
        <View
          style={[
            styles.mealThumb,
            {
              backgroundColor: colors.muted,
              alignItems: "center",
              justifyContent: "center",
            },
          ]}
        >
          <Feather name="image" size={18} color={colors.mutedForeground} />
        </View>
      )}
      <View style={styles.mealInfo}>
        <Text style={[styles.mealName, { color: colors.foreground }]} numberOfLines={1}>
          {item.foodName}
        </Text>
        <Text style={[styles.mealTime, { color: colors.mutedForeground }]}>{time}</Text>
      </View>
      <View style={styles.mealRight}>
        <Text style={[styles.mealCalories, { color: colors.foreground }]}>
          {item.calories}
        </Text>
        <Text style={[styles.mealKcal, { color: colors.mutedForeground }]}>kcal</Text>
        <View
          style={[
            styles.mealDot,
            { backgroundColor: verdictColor },
          ]}
        />
      </View>
    </Pressable>
  );
}

function ScoreRing({
  pct,
  label,
  color,
}: {
  pct: number;
  label: string;
  color: string;
}) {
  const colors = useColors();
  const size = 80;
  const stroke = 8;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = circ * Math.min(pct, 1);

  return (
    <View style={{ alignItems: "center", gap: 6 }}>
      <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: stroke,
            borderColor: colors.muted,
            position: "absolute",
          }}
        />
        <View
          style={{
            width: size - stroke * 2,
            height: size - stroke * 2,
            borderRadius: (size - stroke * 2) / 2,
            backgroundColor: "transparent",
            position: "absolute",
            overflow: "hidden",
          }}
        />
        <Text style={[styles.ringPct, { color: pct > 1 ? (colors.unhealthy as string) : colors.foreground }]}>
          {Math.round(pct * 100)}%
        </Text>
      </View>
      <Text style={[styles.ringLabel, { color: colors.mutedForeground }]}>{label}</Text>
    </View>
  );
}

export default function TodayScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { history, setCurrentAnalysis } = useAnalysis();

  const todayScans = useMemo(
    () => history.filter((item) => isToday(item.timestamp)),
    [history],
  );

  const totals = useMemo(() => {
    const t = {
      calories: 0,
      totalFat: 0,
      saturatedFat: 0,
      cholesterol: 0,
      carbs: 0,
      protein: 0,
      fiber: 0,
    };
    for (const scan of todayScans) {
      t.calories += scan.calories;
      t.totalFat += scan.totalFat;
      t.saturatedFat += scan.saturatedFat;
      t.cholesterol += scan.cholesterol;
      t.carbs += scan.carbs;
      t.protein += scan.protein;
      t.fiber += scan.fiber;
    }
    return t;
  }, [todayScans]);

  const overallScore = useMemo(() => {
    if (todayScans.length === 0) return null;
    const keys: NutrientKey[] = ["calories", "cholesterol", "totalFat", "saturatedFat"];
    const avg = keys.reduce((sum, k) => sum + totals[k] / DAILY_LIMITS[k], 0) / keys.length;
    if (avg < 0.6) return { label: "Excellent", color: colors.healthy as string };
    if (avg < 0.85) return { label: "On Track", color: colors.moderate as string };
    return { label: "Over Limit", color: colors.unhealthy as string };
  }, [todayScans, totals, colors]);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  function openScan(item: AnalysisItem) {
    setCurrentAnalysis(item);
    router.push("/result");
  }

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
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>Today</Text>
          <Text style={[styles.headerDate, { color: colors.mutedForeground }]}>{today}</Text>
        </View>
        {overallScore && (
          <View
            style={[
              styles.scoreBadge,
              { backgroundColor: overallScore.color + "20" },
            ]}
          >
            <View
              style={[styles.scoreDot, { backgroundColor: overallScore.color }]}
            />
            <Text style={[styles.scoreLabel, { color: overallScore.color }]}>
              {overallScore.label}
            </Text>
          </View>
        )}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 20,
          paddingBottom: bottomPad + 24,
        }}
      >
        {todayScans.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Feather name="sun" size={44} color={colors.mutedForeground} />
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              No meals scanned today
            </Text>
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              Snap your first meal of the day to start tracking your nutrition
            </Text>
          </View>
        ) : (
          <>
            <View
              style={[
                styles.summaryCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.summaryTop}>
                <View style={styles.calBlock}>
                  <Text style={[styles.calNum, { color: colors.primary }]}>
                    {Math.round(totals.calories)}
                  </Text>
                  <Text style={[styles.calUnit, { color: colors.mutedForeground }]}>
                    / {DAILY_LIMITS.calories} kcal
                  </Text>
                  <Text style={[styles.calLabel, { color: colors.mutedForeground }]}>
                    Calories consumed
                  </Text>
                </View>
                <View style={styles.mealCount}>
                  <Text style={[styles.mealCountNum, { color: colors.foreground }]}>
                    {todayScans.length}
                  </Text>
                  <Text style={[styles.mealCountLabel, { color: colors.mutedForeground }]}>
                    {todayScans.length === 1 ? "meal" : "meals"}
                  </Text>
                </View>
              </View>
              <AnimatedBar
                value={totals.calories}
                limit={DAILY_LIMITS.calories}
                color={
                  totals.calories / DAILY_LIMITS.calories < 0.6
                    ? (colors.healthy as string)
                    : totals.calories / DAILY_LIMITS.calories < 0.85
                      ? (colors.moderate as string)
                      : (colors.unhealthy as string)
                }
              />
              <Text style={[styles.remaining, { color: colors.mutedForeground }]}>
                {totals.calories < DAILY_LIMITS.calories
                  ? `${Math.round(DAILY_LIMITS.calories - totals.calories)} kcal remaining`
                  : `${Math.round(totals.calories - DAILY_LIMITS.calories)} kcal over daily limit`}
              </Text>
            </View>

            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              Nutrient Breakdown
            </Text>
            <View
              style={[
                styles.nutrientCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              {(Object.keys(DAILY_LIMITS) as NutrientKey[])
                .filter((k) => k !== "calories")
                .map((key, i, arr) => (
                  <View key={key}>
                    <NutrientRow
                      nutrient={key}
                      value={totals[key]}
                      limit={DAILY_LIMITS[key]}
                    />
                    {i < arr.length - 1 && (
                      <View
                        style={[styles.divider, { backgroundColor: colors.border }]}
                      />
                    )}
                  </View>
                ))}
            </View>

            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              Meals Today
            </Text>
            {todayScans.map((item) => (
              <View key={item.id} style={{ marginBottom: 10 }}>
                <MealCard item={item} onPress={() => openScan(item)} />
              </View>
            ))}
          </>
        )}
      </ScrollView>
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
  headerTitle: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
  },
  headerDate: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
  scoreBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  scoreDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  scoreLabel: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  emptyContainer: {
    alignItems: "center",
    paddingTop: 80,
    gap: 12,
  },
  emptyTitle: {
    fontSize: 20,
    fontFamily: "Inter_600SemiBold",
  },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    maxWidth: 260,
    lineHeight: 20,
  },
  summaryCard: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    marginBottom: 24,
    gap: 14,
  },
  summaryTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  calBlock: {
    gap: 2,
  },
  calNum: {
    fontSize: 44,
    fontFamily: "Inter_700Bold",
    lineHeight: 48,
  },
  calUnit: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  calLabel: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  mealCount: {
    alignItems: "center",
  },
  mealCountNum: {
    fontSize: 32,
    fontFamily: "Inter_700Bold",
  },
  mealCountLabel: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  remaining: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  sectionTitle: {
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 12,
  },
  nutrientCard: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    marginBottom: 24,
  },
  nutrientRow: {
    paddingVertical: 14,
    gap: 8,
  },
  nutrientMeta: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  nutrientName: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  nutrientNumbers: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  barBg: {
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: 4,
  },
  mealCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  mealThumb: {
    width: 48,
    height: 48,
    borderRadius: 10,
    flexShrink: 0,
  },
  mealInfo: {
    flex: 1,
    gap: 3,
  },
  mealName: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  mealTime: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  mealRight: {
    alignItems: "flex-end",
    gap: 2,
  },
  mealCalories: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
  mealKcal: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  mealDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 2,
  },
  ringPct: {
    fontSize: 14,
    fontFamily: "Inter_700Bold",
  },
  ringLabel: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
  },
});
