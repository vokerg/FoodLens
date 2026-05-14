type Lang = "en" | "ru";

function detectLanguage(): Lang {
  try {
    if (typeof navigator !== "undefined" && navigator.language) {
      return navigator.language.startsWith("ru") ? "ru" : "en";
    }
    const locale = new Intl.DateTimeFormat().resolvedOptions().locale;
    return locale.startsWith("ru") ? "ru" : "en";
  } catch {
    return "en";
  }
}

let _lang: Lang | null = null;
export function getLang(): Lang {
  if (!_lang) _lang = detectLanguage();
  return _lang;
}

const en = {
  // App
  appName: "FoodLens",
  appTagline: "Snap. Analyze. Know.",

  // Home
  tapToScan: "Tap to scan food",
  analyzing: "Analyzing your food...",
  photoLibrary: "Photo Library",
  scanBarcode: "Scan Barcode",
  recentScans: "Recent Scans",
  seeAll: "See all",
  firstMealPrompt: "Snap your first meal to get started",
  cameraPermissionRequired: "Camera permission is required to take photos.",
  photoPermissionRequired: "Photo library permission is required.",

  // Verdict badges
  healthy: "Healthy",
  moderate: "Moderate",
  unhealthy: "Unhealthy",

  // Result screen
  servingSize: "Serving size",
  healthyChoice: "Healthy Choice",
  moderateImpact: "Moderate Impact",
  highImpact: "High Impact",
  calories: "Calories",
  macronutrients: "Macronutrients",
  totalFat: "Total Fat",
  saturatedFat: "Saturated Fat",
  carbs: "Carbs",
  protein: "Protein",
  fiber: "Fiber",
  cholesterol: "Cholesterol",
  cholesterolImpact: "Cholesterol Impact",
  dailyLimit: "mg daily limit",
  scanAnother: "Scan Another",
  continueInChatGPT: "Continue in ChatGPT",
  analysisCopied: "Analysis copied!",
  pasteInChatGPT:
    "Paste it into the ChatGPT message box to start the conversation",
  noAnalysis: "No analysis available",

  // Ingredients editor
  ingredients: "Ingredients",
  adjustHint: "Tap any quantity to edit, then recalculate",
  recalculate: "Recalculate Nutrition",
  reanalyzeName: "Re-analyze with new name",
  reanalyzing: "Re-analyzing...",
  reanalyzeFailed: "Re-analysis failed. Please try again.",
  cancelChanges: "Cancel changes",
  foodNamePlaceholder: "Food name...",

  // Today screen
  today: "Today",
  noMealsToday: "No meals scanned today",
  noMealsTodayDesc:
    "Snap your first meal of the day to start tracking your nutrition",
  nutrientBreakdown: "Nutrient Breakdown",
  mealsToday: "Meals Today",
  overLimit: "over limit",
  excellent: "Excellent",
  onTrack: "On Track",
  overLimitBadge: "Over Limit",
  caloriesConsumed: "Calories consumed",
  meals: "meals",
  meal: "meal",

  // Barcode
  pointAtBarcode:
    "Point camera at a barcode on any packaged food product",
  productNotFound:
    "Product not found in database.\nTry taking a photo instead.",
  lookupFailed: "Lookup failed. Tap to try again.",
  lookingUp: "Looking up product...",
  cancel: "Cancel",
  cameraAccessRequired: "Camera Access Required",
  allowCameraDesc:
    "Allow camera access to scan barcodes on packaged food products",
  allowCamera: "Allow Camera",
};

const ru: typeof en = {
  appName: "FoodLens",
  appTagline: "Сфотографируй. Анализируй. Знай.",

  tapToScan: "Нажми для сканирования",
  analyzing: "Анализируем...",
  photoLibrary: "Библиотека фото",
  scanBarcode: "Штрихкод",
  recentScans: "Недавние сканы",
  seeAll: "Все",
  firstMealPrompt: "Сфотографируй первое блюдо, чтобы начать",
  cameraPermissionRequired: "Требуется доступ к камере.",
  photoPermissionRequired: "Требуется доступ к фотографиям.",

  healthy: "Полезно",
  moderate: "Умеренно",
  unhealthy: "Нежелательно",

  servingSize: "Порция",
  healthyChoice: "Здоровый выбор",
  moderateImpact: "Умеренное влияние",
  highImpact: "Высокое влияние",
  calories: "Калории",
  macronutrients: "Макронутриенты",
  totalFat: "Жиры",
  saturatedFat: "Насыщенные жиры",
  carbs: "Углеводы",
  protein: "Белки",
  fiber: "Клетчатка",
  cholesterol: "Холестерин",
  cholesterolImpact: "Влияние на холестерин",
  dailyLimit: "мг суточная норма",
  scanAnother: "Сканировать ещё",
  continueInChatGPT: "Открыть в ChatGPT",
  analysisCopied: "Анализ скопирован!",
  pasteInChatGPT: "Вставь текст в поле сообщения ChatGPT",
  noAnalysis: "Нет данных для анализа",

  ingredients: "Состав",
  adjustHint: "Измени граммовку для пересчёта",
  recalculate: "Пересчитать",
  reanalyzeName: "Пересчитать с новым названием",
  reanalyzing: "Пересчитываем...",
  reanalyzeFailed: "Ошибка. Попробуй снова.",
  cancelChanges: "Отменить",
  foodNamePlaceholder: "Название блюда...",

  today: "Сегодня",
  noMealsToday: "Сегодня сканов нет",
  noMealsTodayDesc:
    "Сфотографируй первое блюдо, чтобы начать отслеживать питание",
  nutrientBreakdown: "Нутриенты",
  mealsToday: "Блюда за день",
  overLimit: "превышение",
  excellent: "Отлично",
  onTrack: "В норме",
  overLimitBadge: "Превышение",
  caloriesConsumed: "Потреблено калорий",
  meals: "блюда",
  meal: "блюдо",

  pointAtBarcode: "Направь камеру на штрихкод упакованного продукта",
  productNotFound: "Продукт не найден.\nПопробуй сфотографировать.",
  lookupFailed: "Ошибка поиска. Попробуй снова.",
  lookingUp: "Ищем продукт...",
  cancel: "Отмена",
  cameraAccessRequired: "Нужен доступ к камере",
  allowCameraDesc:
    "Разреши доступ к камере для сканирования штрихкодов",
  allowCamera: "Разрешить",
};

const translations = { en, ru };

export function useT() {
  return translations[getLang()];
}
