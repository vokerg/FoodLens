import { Router } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";

const router = Router();

type Lang = "en" | "ru";

function langInstruction(lang: Lang): string {
  return lang === "ru"
    ? "Respond in Russian. All text fields (foodName, description, ingredient names, verdictReason, servingSize) must be in Russian."
    : "Respond in English.";
}

const NUTRITION_JSON_SCHEMA = `{
  "foodName": "concise name of the food or dish",
  "description": "ingredient breakdown with estimated quantities and weights, e.g. '2 large eggs (approx. 120g), pan-fried in 5ml olive oil, served on 1 slice white bread (35g) with 10g butter'",
  "ingredients": [
    { "name": "ingredient name", "quantity": <number>, "unit": "g or ml or tsp or tbsp or piece or slice" }
  ],
  "calories": <number, kcal for the total serving>,
  "totalFat": <number, grams>,
  "saturatedFat": <number, grams>,
  "carbs": <number, grams>,
  "protein": <number, grams>,
  "fiber": <number, grams>,
  "cholesterol": <number, mg>,
  "servingSize": "total estimated weight or volume of the serving",
  "verdict": "healthy" or "moderate" or "unhealthy",
  "verdictReason": "one sentence explaining the cholesterol impact and overall health verdict"
}`;

const VERDICT_RULES = `Verdict rules:
- "healthy": cholesterol < 100mg AND overall good nutritional profile
- "moderate": cholesterol 100-200mg OR elevated saturated fat (5-15g)
- "unhealthy": cholesterol > 200mg OR very high saturated fat (>15g) OR excessive calories (>800kcal per serving)`;

function calcVerdict(
  cholesterol: number,
  saturatedFat: number,
  calories: number,
): "healthy" | "moderate" | "unhealthy" {
  if (cholesterol > 200 || saturatedFat > 15 || calories > 800) return "unhealthy";
  if (cholesterol >= 100 || (saturatedFat >= 5 && saturatedFat <= 15)) return "moderate";
  return "healthy";
}

function buildVerdictReason(
  foodName: string,
  verdict: "healthy" | "moderate" | "unhealthy",
  cholesterol: number,
  saturatedFat: number,
  calories: number,
): string {
  if (verdict === "healthy") {
    return `${foodName} has low cholesterol (${cholesterol}mg) and a balanced nutritional profile, making it a heart-friendly choice.`;
  }
  if (verdict === "moderate") {
    if (cholesterol >= 100) {
      return `${foodName} contains moderate cholesterol (${cholesterol}mg), which is ${Math.round((cholesterol / 300) * 100)}% of the 300mg daily limit.`;
    }
    return `${foodName} has elevated saturated fat (${saturatedFat}g), which can raise LDL cholesterol over time.`;
  }
  if (cholesterol > 200) {
    return `${foodName} is high in cholesterol (${cholesterol}mg — ${Math.round((cholesterol / 300) * 100)}% of the 300mg daily limit), which may impact heart health.`;
  }
  if (saturatedFat > 15) {
    return `${foodName} is very high in saturated fat (${saturatedFat}g), significantly raising cholesterol levels.`;
  }
  return `${foodName} is calorie-dense (${calories}kcal per serving) and should be consumed in moderation.`;
}

router.post("/food/analyze", async (req, res) => {
  try {
    const { imageBase64, mimeType = "image/jpeg", language = "en" } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      language?: Lang;
    };

    if (!imageBase64) {
      res.status(400).json({ error: "imageBase64 is required" });
      return;
    }

    const prompt = `You are a nutrition expert. Analyze this food image and return detailed nutritional information.

${langInstruction(language)}

Return ONLY a valid JSON object — no markdown, no code blocks, no explanation before or after. Exactly these fields:
${NUTRITION_JSON_SCHEMA}

${VERDICT_RULES}

List every distinct ingredient separately in the ingredients array with its estimated quantity. Be specific and measurable.`;

    const response = await openai.chat.completions.create({
      model: "gpt-5.4",
      max_completion_tokens: 1024,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: { url: `data:${mimeType};base64,${imageBase64}` },
            },
            { type: "text", text: prompt },
          ],
        },
      ],
    });

    const content = response.choices[0]?.message?.content ?? "";
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      req.log.error({ content }, "Failed to extract JSON from AI response");
      res.status(500).json({ error: "Failed to analyze food image" });
      return;
    }

    res.json(JSON.parse(jsonMatch[0]) as Record<string, unknown>);
  } catch (err) {
    req.log.error({ err }, "Food analysis failed");
    res.status(500).json({ error: "Failed to analyze food image" });
  }
});

interface ReanalyzeIngredient {
  name: string;
  quantity: number;
  unit: string;
}

router.post("/food/reanalyze", async (req, res) => {
  try {
    const { foodDescription, ingredients, language = "en" } = req.body as {
      foodDescription?: string;
      ingredients?: ReanalyzeIngredient[];
      language?: Lang;
    };

    let contextDescription: string;

    if (ingredients && ingredients.length > 0) {
      const ingList = ingredients
        .map((i) => `- ${i.name}: ${i.quantity} ${i.unit}`)
        .join("\n");
      contextDescription = `Ingredient breakdown (user-adjusted quantities):\n${ingList}`;
      if (foodDescription) {
        contextDescription = `Food: ${foodDescription}\n${contextDescription}`;
      }
    } else if (foodDescription?.trim()) {
      contextDescription = foodDescription.trim();
    } else {
      res.status(400).json({ error: "foodDescription or ingredients required" });
      return;
    }

    const prompt = `You are a nutrition expert. Recalculate nutrition based on these exact user-specified quantities.

${langInstruction(language)}

${contextDescription}

Calculate accurate nutrition totals for ALL ingredients combined. Return ONLY a valid JSON object — no markdown, no code blocks, no explanation. Exactly these fields:
${NUTRITION_JSON_SCHEMA}

${VERDICT_RULES}

IMPORTANT: Use the user's exact quantities. Keep the ingredients array matching what the user provided (same names, same units, with the user's quantities). Be precise.`;

    const response = await openai.chat.completions.create({
      model: "gpt-5.4",
      max_completion_tokens: 1024,
      messages: [{ role: "user", content: prompt }],
    });

    const content = response.choices[0]?.message?.content ?? "";
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      req.log.error({ content }, "Failed to extract JSON from reanalyze response");
      res.status(500).json({ error: "Failed to re-analyze food" });
      return;
    }

    res.json(JSON.parse(jsonMatch[0]) as Record<string, unknown>);
  } catch (err) {
    req.log.error({ err }, "Food re-analysis failed");
    res.status(500).json({ error: "Failed to re-analyze food" });
  }
});

interface OffNutriments {
  "energy-kcal_serving"?: number;
  "energy-kcal_100g"?: number;
  fat_serving?: number;
  fat_100g?: number;
  "saturated-fat_serving"?: number;
  "saturated-fat_100g"?: number;
  carbohydrates_serving?: number;
  carbohydrates_100g?: number;
  proteins_serving?: number;
  proteins_100g?: number;
  fiber_serving?: number;
  fiber_100g?: number;
  cholesterol_serving?: number;
  cholesterol_100g?: number;
}

interface OffProduct {
  product_name?: string;
  product_name_en?: string;
  brands?: string;
  serving_size?: string;
  serving_quantity?: number;
  nutriments?: OffNutriments;
}

interface OffResponse {
  status: number;
  product?: OffProduct;
}

router.get("/food/barcode/:barcode", async (req, res) => {
  const { barcode } = req.params;

  if (!barcode || !/^\d{6,14}$/.test(barcode.replace(/[^0-9]/g, ""))) {
    res.status(400).json({ error: "Invalid barcode" });
    return;
  }

  try {
    const offUrl = `https://world.openfoodfacts.org/api/v0/product/${encodeURIComponent(barcode)}.json`;
    const offRes = await fetch(offUrl, {
      headers: { "User-Agent": "FoodLens/1.0 (food nutrition app)" },
      signal: AbortSignal.timeout(8000),
    });

    if (!offRes.ok) {
      res.status(503).json({ error: "Product database unavailable" });
      return;
    }

    const offData = (await offRes.json()) as OffResponse;

    if (offData.status !== 1 || !offData.product) {
      res.status(404).json({ error: "Product not found" });
      return;
    }

    const p = offData.product;
    const n = p.nutriments ?? {};

    const productName =
      p.product_name_en?.trim() || p.product_name?.trim() || "Unknown Product";
    const brand = p.brands?.split(",")[0]?.trim();
    const foodName = brand ? `${productName} (${brand})` : productName;
    const servingQty = p.serving_quantity ?? 100;
    const servingSize = p.serving_size ?? `${servingQty}g`;
    const ratio = servingQty / 100;

    function val(perServing: number | undefined, per100g: number | undefined): number {
      if (perServing != null) return Math.round(perServing * 10) / 10;
      if (per100g != null) return Math.round(per100g * ratio * 10) / 10;
      return 0;
    }

    const calories = Math.round(val(n["energy-kcal_serving"], n["energy-kcal_100g"]));
    const totalFat = val(n.fat_serving, n.fat_100g);
    const saturatedFat = val(n["saturated-fat_serving"], n["saturated-fat_100g"]);
    const carbs = val(n.carbohydrates_serving, n.carbohydrates_100g);
    const protein = val(n.proteins_serving, n.proteins_100g);
    const fiber = val(n.fiber_serving, n.fiber_100g);
    const cholesterol = val(n.cholesterol_serving, n.cholesterol_100g);

    const verdict = calcVerdict(cholesterol, saturatedFat, calories);
    const verdictReason = buildVerdictReason(foodName, verdict, cholesterol, saturatedFat, calories);
    const description = `${foodName} — scanned from barcode. Serving: ${servingSize}.`;

    res.json({
      foodName,
      description,
      ingredients: [{ name: foodName, quantity: servingQty, unit: "g" }],
      calories,
      totalFat,
      saturatedFat,
      carbs,
      protein,
      fiber,
      cholesterol,
      servingSize,
      verdict,
      verdictReason,
    });
  } catch (err) {
    req.log.error({ err, barcode }, "Barcode lookup failed");
    res.status(500).json({ error: "Barcode lookup failed" });
  }
});

export default router;
