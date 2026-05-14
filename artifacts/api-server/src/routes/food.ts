import { Router } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";

const router = Router();

const NUTRITION_JSON_SCHEMA = `{
  "foodName": "name of the food or dish",
  "description": "brief 1-2 sentence description",
  "calories": <number, kcal for a typical serving>,
  "totalFat": <number, grams>,
  "saturatedFat": <number, grams>,
  "carbs": <number, grams>,
  "protein": <number, grams>,
  "fiber": <number, grams>,
  "cholesterol": <number, mg>,
  "servingSize": "description of estimated serving size",
  "verdict": "healthy" or "moderate" or "unhealthy",
  "verdictReason": "one sentence explaining the cholesterol impact and overall health verdict"
}`;

const VERDICT_RULES = `Verdict rules:
- "healthy": cholesterol < 100mg AND overall good nutritional profile
- "moderate": cholesterol 100-200mg OR elevated saturated fat (5-15g)
- "unhealthy": cholesterol > 200mg OR very high saturated fat (>15g) OR excessive calories (>800kcal per serving)`;

router.post("/food/analyze", async (req, res) => {
  try {
    const { imageBase64, mimeType = "image/jpeg" } = req.body as {
      imageBase64?: string;
      mimeType?: string;
    };

    if (!imageBase64) {
      res.status(400).json({ error: "imageBase64 is required" });
      return;
    }

    const prompt = `You are a nutrition expert. Analyze this food image and return detailed nutritional information.

Return ONLY a valid JSON object — no markdown, no code blocks, no explanation before or after. Exactly these fields:
${NUTRITION_JSON_SCHEMA}

${VERDICT_RULES}

Estimate all values for a typical single serving. Be accurate and specific.`;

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

router.post("/food/reanalyze", async (req, res) => {
  try {
    const { foodDescription } = req.body as { foodDescription?: string };

    if (!foodDescription?.trim()) {
      res.status(400).json({ error: "foodDescription is required" });
      return;
    }

    const prompt = `You are a nutrition expert. The user has identified this food as: "${foodDescription.trim()}"

Based on this description, provide accurate nutritional information for a typical serving.

Return ONLY a valid JSON object — no markdown, no code blocks, no explanation. Exactly these fields:
${NUTRITION_JSON_SCHEMA}

${VERDICT_RULES}

Use the user's description as the authoritative food identity. Estimate all values for a typical single serving.`;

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

export default router;
