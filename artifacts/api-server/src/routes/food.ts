import { Router } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";

const router = Router();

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
{
  "foodName": "name of the food or dish",
  "description": "brief 1-2 sentence description of what you see in the image",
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
}

Verdict rules:
- "healthy": cholesterol < 100mg AND overall good nutritional profile
- "moderate": cholesterol 100-200mg OR elevated saturated fat (5-15g)
- "unhealthy": cholesterol > 200mg OR very high saturated fat (>15g) OR excessive calories (>800kcal per serving)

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
              image_url: {
                url: `data:${mimeType};base64,${imageBase64}`,
              },
            },
            {
              type: "text",
              text: prompt,
            },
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

    const nutritionData = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
    res.json(nutritionData);
  } catch (err) {
    req.log.error({ err }, "Food analysis failed");
    res.status(500).json({ error: "Failed to analyze food image" });
  }
});

export default router;
