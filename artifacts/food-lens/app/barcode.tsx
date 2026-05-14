import * as Haptics from "expo-haptics";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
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
const SCAN_WINDOW_SIZE = 260;

function Corner({
  position,
  color,
}: {
  position: "tl" | "tr" | "bl" | "br";
  color: string;
}) {
  const isTop = position === "tl" || position === "tr";
  const isLeft = position === "tl" || position === "bl";
  const size = 28;
  const thickness = 3;
  const radius = 6;

  return (
    <View
      style={{
        position: "absolute",
        top: isTop ? 0 : undefined,
        bottom: !isTop ? 0 : undefined,
        left: isLeft ? 0 : undefined,
        right: !isLeft ? 0 : undefined,
        width: size,
        height: size,
      }}
    >
      <View
        style={{
          position: "absolute",
          top: isTop ? 0 : undefined,
          bottom: !isTop ? 0 : undefined,
          left: isLeft ? 0 : undefined,
          right: !isLeft ? 0 : undefined,
          width: size,
          height: thickness,
          backgroundColor: color,
          borderTopLeftRadius: isTop && isLeft ? radius : 0,
          borderTopRightRadius: isTop && !isLeft ? radius : 0,
          borderBottomLeftRadius: !isTop && isLeft ? radius : 0,
          borderBottomRightRadius: !isTop && !isLeft ? radius : 0,
        }}
      />
      <View
        style={{
          position: "absolute",
          top: isTop ? 0 : undefined,
          bottom: !isTop ? 0 : undefined,
          left: isLeft ? 0 : undefined,
          right: !isLeft ? 0 : undefined,
          width: thickness,
          height: size,
          backgroundColor: color,
          borderTopLeftRadius: isTop && isLeft ? radius : 0,
          borderTopRightRadius: isTop && !isLeft ? radius : 0,
          borderBottomLeftRadius: !isTop && isLeft ? radius : 0,
          borderBottomRightRadius: !isTop && !isLeft ? radius : 0,
        }}
      />
    </View>
  );
}

export default function BarcodeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const { setCurrentAnalysis, addToHistory } = useAnalysis();

  const [scanned, setScanned] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastBarcode, setLastBarcode] = useState<string | null>(null);

  const scanLineAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanLineAnim, {
          toValue: 1,
          duration: 2000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(scanLineAnim, {
          toValue: 0,
          duration: 2000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [scanLineAnim]);

  async function handleBarcodeScanned({ data }: { type: string; data: string }) {
    if (scanned || isLoading) return;
    if (data === lastBarcode) return;
    setScanned(true);
    setLastBarcode(data);
    setError(null);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setIsLoading(true);

    try {
      const response = await fetch(
        `${BASE_URL}/api/food/barcode/${encodeURIComponent(data)}`,
      );

      if (response.status === 404) {
        setError("Product not found in database.\nTry taking a photo instead.");
        setScanned(false);
        setIsLoading(false);
        return;
      }

      if (!response.ok) throw new Error("Lookup failed");

      const analysisData = (await response.json()) as Omit<
        AnalysisItem,
        "id" | "timestamp" | "imageUri"
      >;

      const item: AnalysisItem = {
        ...analysisData,
        id: Date.now().toString() + Math.random().toString(36).slice(2, 9),
        timestamp: Date.now(),
        imageUri: "",
      };
      setCurrentAnalysis(item);
      await addToHistory(item);
      router.replace("/result");
    } catch {
      setError("Lookup failed. Tap to try again.");
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setScanned(false);
    } finally {
      setIsLoading(false);
    }
  }

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  if (!permission) {
    return (
      <View style={[styles.container, { backgroundColor: "#000" }]}>
        <ActivityIndicator color="#fff" />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.permissionContent, { paddingTop: topPad + 20 }]}>
          <Feather name="camera-off" size={48} color={colors.mutedForeground} />
          <Text style={[styles.permissionTitle, { color: colors.foreground }]}>
            Camera Access Required
          </Text>
          <Text style={[styles.permissionText, { color: colors.mutedForeground }]}>
            Allow camera access to scan barcodes on packaged food products
          </Text>
          <Pressable
            style={[styles.permissionBtn, { backgroundColor: colors.primary }]}
            onPress={() => void requestPermission()}
          >
            <Text style={styles.permissionBtnText}>Allow Camera</Text>
          </Pressable>
          <Pressable onPress={() => router.back()}>
            <Text style={[styles.cancelLink, { color: colors.mutedForeground }]}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{
          barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e", "code128", "qr"],
        }}
        onBarcodeScanned={scanned || isLoading ? undefined : handleBarcodeScanned}
      />

      <View style={[styles.topOverlay, { height: (400 - SCAN_WINDOW_SIZE) / 2 + topPad + 60 }]} />
      <View style={styles.middleRow}>
        <View style={styles.sideOverlay} />
        <View style={[styles.scanWindow, { width: SCAN_WINDOW_SIZE, height: SCAN_WINDOW_SIZE }]}>
          <Corner position="tl" color={isLoading ? "#fff" : colors.primary} />
          <Corner position="tr" color={isLoading ? "#fff" : colors.primary} />
          <Corner position="bl" color={isLoading ? "#fff" : colors.primary} />
          <Corner position="br" color={isLoading ? "#fff" : colors.primary} />

          {!isLoading && !scanned && (
            <Animated.View
              style={[
                styles.scanLine,
                {
                  backgroundColor: colors.primary,
                  transform: [
                    {
                      translateY: scanLineAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, SCAN_WINDOW_SIZE - 4],
                      }),
                    },
                  ],
                },
              ]}
            />
          )}

          {isLoading && (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator color="#fff" size="large" />
              <Text style={styles.loadingText}>Looking up product...</Text>
            </View>
          )}
        </View>
        <View style={styles.sideOverlay} />
      </View>
      <View style={styles.bottomOverlay}>
        <View style={styles.bottomContent}>
          {error ? (
            <View style={styles.errorBox}>
              <Feather name="alert-circle" size={18} color="#FF6B6B" />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : (
            <Text style={styles.instructionText}>
              Point camera at a barcode on any packaged food product
            </Text>
          )}
          <Pressable
            style={({ pressed }) => [styles.cancelBtn, { opacity: pressed ? 0.7 : 1 }]}
            onPress={() => router.back()}
          >
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </Pressable>
        </View>
        <View style={{ height: bottomPad }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  topOverlay: {
    backgroundColor: "rgba(0,0,0,0.6)",
    width: "100%",
  },
  middleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  sideOverlay: {
    flex: 1,
    height: SCAN_WINDOW_SIZE,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  scanWindow: {
    position: "relative",
    overflow: "visible",
  },
  scanLine: {
    position: "absolute",
    left: 4,
    right: 4,
    height: 2,
    borderRadius: 1,
    opacity: 0.85,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  loadingText: {
    color: "#fff",
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  bottomOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    width: "100%",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  bottomContent: {
    alignItems: "center",
    gap: 20,
    paddingHorizontal: 32,
    paddingBottom: 16,
  },
  instructionText: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 20,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255,107,107,0.15)",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  errorText: {
    color: "#FF6B6B",
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    flex: 1,
    lineHeight: 18,
  },
  cancelBtn: {
    backgroundColor: "rgba(255,255,255,0.15)",
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 28,
  },
  cancelBtnText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  permissionContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 16,
  },
  permissionTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
  },
  permissionText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 280,
  },
  permissionBtn: {
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 8,
  },
  permissionBtnText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  cancelLink: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
});
