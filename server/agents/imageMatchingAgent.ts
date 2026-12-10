import { Type } from '@google/genai';
import type { AIVisualProfile, ItemRecord } from '../../shared/types.ts';
import { loadImageAsInlineData } from '../uploads.ts';
import { GEMINI_TEXT_MODEL, getGeminiClient, isGeminiConfigured } from './geminiClient.ts';

export async function analyzeItemImage(imageUrl: string): Promise<{
  profile: AIVisualProfile | null;
  aiPowered: boolean;
  notice?: string;
}> {
  if (!imageUrl) {
    return { profile: null, aiPowered: false, notice: 'No image provided.' };
  }
  if (!isGeminiConfigured()) {
    return {
      profile: null,
      aiPowered: false,
      notice: 'GEMINI_API_KEY is not configured; visual AI extraction skipped.',
    };
  }

  const inline = await loadImageAsInlineData(imageUrl);
  if (!inline) {
    return { profile: null, aiPowered: false, notice: 'Could not read uploaded image file.' };
  }

  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: GEMINI_TEXT_MODEL,
    contents: {
      parts: [
        { inlineData: { mimeType: inline.mimeType, data: inline.data } },
        {
          text:
            'Analyze this lost or found item photograph objectively. Identify the object type, primary colors, visible physical features (zippers, scuffs, stickers, engravings, straps), likely material, visible brand if legible, and a concise 1-sentence visual summary. Do not invent unseen details.',
        },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          objectType: { type: Type.STRING },
          primaryColors: { type: Type.ARRAY, items: { type: Type.STRING } },
          visibleFeatures: { type: Type.ARRAY, items: { type: Type.STRING } },
          material: { type: Type.STRING },
          brandGuess: { type: Type.STRING },
          summary: { type: Type.STRING },
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<AIVisualProfile>;
  return {
    aiPowered: true,
    profile: {
      objectType: parsed.objectType || 'Unspecified item',
      primaryColors: Array.isArray(parsed.primaryColors) ? parsed.primaryColors : [],
      visibleFeatures: Array.isArray(parsed.visibleFeatures) ? parsed.visibleFeatures : [],
      material: parsed.material || 'Unknown',
      brandGuess: parsed.brandGuess || 'Not visible',
      summary: parsed.summary || 'Visual features extracted.',
    },
  };
}

export async function compareItemImages(
  lostItem: ItemRecord,
  foundItem: ItemRecord
): Promise<{ score: number; comparison: string; aiPowered: boolean }> {
  if (!isGeminiConfigured()) {
    // Transparent deterministic metadata fallback when GEMINI_API_KEY is missing
    const sameCategory = lostItem.category === foundItem.category;
    const colorOverlap =
      lostItem.color &&
      foundItem.color &&
      (lostItem.color.toLowerCase().includes(foundItem.color.toLowerCase()) ||
        foundItem.color.toLowerCase().includes(lostItem.color.toLowerCase()));
    const fallbackScore = sameCategory ? (colorOverlap ? 68 : 42) : 15;
    return {
      score: fallbackScore,
      aiPowered: false,
      comparison:
        'GEMINI_API_KEY is not configured in Secrets. Fallback attribute check compared category and reported color only.',
    };
  }

  const [lostImg, foundImg] = await Promise.all([
    loadImageAsInlineData(lostItem.imageUrl),
    loadImageAsInlineData(foundItem.imageUrl),
  ]);

  const ai = getGeminiClient();
  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (lostImg) {
    parts.push({ text: 'Photograph A (Lost Item):' });
    parts.push({ inlineData: { mimeType: lostImg.mimeType, data: lostImg.data } });
  }
  if (foundImg) {
    parts.push({ text: 'Photograph B (Found Item):' });
    parts.push({ inlineData: { mimeType: foundImg.mimeType, data: foundImg.data } });
  }

  parts.push({
    text: `Compare the visual appearance of these two reported items.
Lost item metadata: "${lostItem.itemName}" (${lostItem.category}), color: "${lostItem.color}", visual summary: "${lostItem.aiVisualProfile?.summary ?? lostItem.description}".
Found item metadata: "${foundItem.itemName}" (${foundItem.category}), color: "${foundItem.color}", visual summary: "${foundItem.aiVisualProfile?.summary ?? foundItem.description}".

Score their visual similarity from 0 to 100.
Rules:
- Different object categories (e.g. a wallet vs a backpack) must score under 20.
- Similar object type, color, and distinctive visible features (zippers, scuffs, stickers, key fobs) should score 75-95.
- Never claim two objects are definitely identical based only on appearance; describe them as potentially similar and cite visible attributes.`,
  });

  const response = await ai.models.generateContent({
    model: GEMINI_TEXT_MODEL,
    contents: { parts },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          score: { type: Type.INTEGER },
          comparison: { type: Type.STRING },
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    score?: number;
    comparison?: string;
  };
  const clamped = Math.max(0, Math.min(100, Math.round(parsed.score ?? 0)));
  return {
    score: clamped,
    comparison:
      parsed.comparison || 'Visual comparison completed; review photographs manually.',
    aiPowered: true,
  };
}
