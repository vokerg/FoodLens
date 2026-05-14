import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

export interface Ingredient {
  name: string;
  quantity: number;
  unit: string;
}

export interface AnalysisItem {
  id: string;
  timestamp: number;
  imageUri: string;
  foodName: string;
  description: string;
  ingredients?: Ingredient[];
  calories: number;
  totalFat: number;
  saturatedFat: number;
  carbs: number;
  protein: number;
  fiber: number;
  cholesterol: number;
  servingSize: string;
  verdict: "healthy" | "moderate" | "unhealthy";
  verdictReason: string;
}

interface AnalysisContextType {
  currentAnalysis: AnalysisItem | null;
  setCurrentAnalysis: (item: AnalysisItem | null) => void;
  history: AnalysisItem[];
  addToHistory: (item: AnalysisItem) => Promise<void>;
  updateInHistory: (item: AnalysisItem) => Promise<void>;
  removeFromHistory: (id: string) => Promise<void>;
}

const AnalysisContext = createContext<AnalysisContextType | null>(null);

const HISTORY_KEY = "@food_lens_history";
const MAX_HISTORY = 50;

export function AnalysisProvider({ children }: { children: React.ReactNode }) {
  const [currentAnalysis, setCurrentAnalysis] = useState<AnalysisItem | null>(null);
  const [history, setHistory] = useState<AnalysisItem[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(HISTORY_KEY)
      .then((data) => {
        if (data) setHistory(JSON.parse(data) as AnalysisItem[]);
      })
      .catch(() => {});
  }, []);

  const addToHistory = useCallback(
    async (item: AnalysisItem) => {
      const newHistory = [item, ...history].slice(0, MAX_HISTORY);
      setHistory(newHistory);
      await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(newHistory));
    },
    [history],
  );

  const updateInHistory = useCallback(
    async (item: AnalysisItem) => {
      const newHistory = history.map((h) => (h.id === item.id ? item : h));
      setHistory(newHistory);
      await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(newHistory));
    },
    [history],
  );

  const removeFromHistory = useCallback(
    async (id: string) => {
      const newHistory = history.filter((item) => item.id !== id);
      setHistory(newHistory);
      await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(newHistory));
    },
    [history],
  );

  return (
    <AnalysisContext.Provider
      value={{
        currentAnalysis,
        setCurrentAnalysis,
        history,
        addToHistory,
        updateInHistory,
        removeFromHistory,
      }}
    >
      {children}
    </AnalysisContext.Provider>
  );
}

export function useAnalysis(): AnalysisContextType {
  const ctx = useContext(AnalysisContext);
  if (!ctx) throw new Error("useAnalysis must be used within AnalysisProvider");
  return ctx;
}
