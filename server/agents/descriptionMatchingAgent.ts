import { Type } from '@google/genai';
import type { DuplicateWarning, ItemRecord, LanguageCode } from '../../shared/types.ts';
import { GEMINI_TEXT_MODEL, getGeminiClient, isGeminiConfigured } from './geminiClient.ts';

const LANGUAGE_NAMES: Record<LanguageCode, string> = {
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  hi: 'Hindi',
  de: 'German',
};

export async function compareItemDescriptions(
  lostItem: ItemRecord,
  foundItem: ItemRecord
): Promise<{ score: number; comparison: string; aiPowered: boolean }> {
  if (!isGeminiConfigured()) {
    const lostTokens = new Set(
      `${lostItem.itemName} ${lostItem.color} ${lostItem.description} ${lostItem.uniqueFeatures}`
        .toLowerCase()
        .split(/\W+/)
        .filter((w) => w.length > 2)
    );
    const foundTokens = new Set(
      `${foundItem.itemName} ${foundItem.color} ${foundItem.description} ${foundItem.uniqueFeatures}`
        .toLowerCase()
        .split(/\W+/)
        .filter((w) => w.length > 2)
    );
    let overlap = 0;
    for (const token of lostTokens) {
      if (foundTokens.has(token)) overlap++;
    }
    const union = Math.max(1, lostTokens.size + foundTokens.size - overlap);
    const jaccard = Math.round((overlap / union) * 100);
    return {
      score: Math.min(100, jaccard + (lostItem.category === foundItem.category ? 25 : 0)),
      aiPowered: false,
      comparison:
        'GEMINI_API_KEY is not configured in Secrets. Fallback keyword overlap used instead of semantic AI comparison.',
    };
  }

  const ai = getGeminiClient();
  const prompt = `Compare these two public lost-and-found item descriptions for semantic similarity.
Note: Do NOT assume items are identical; evaluate whether synonyms and descriptive phrasing could refer to the same physical object (for example, "small brown mark" and "brown spot").

Lost Item:
- Name: ${lostItem.itemName}
- Category: ${lostItem.category}
- Color: ${lostItem.color}
- Brand: ${lostItem.brand || 'Not specified'}
- Description: ${lostItem.description}
- Unique features: ${lostItem.uniqueFeatures || 'None listed'}

Found Item:
- Name: ${foundItem.itemName}
- Category: ${foundItem.category}
- Color: ${foundItem.color}
- Brand: ${foundItem.brand || 'Not specified'}
- Description: ${foundItem.description}
- Unique features: ${foundItem.uniqueFeatures || 'None listed'}

Return JSON with:
- score: integer 0-100 representing semantic description similarity
- comparison: 1-2 sentence explanation highlighting matching keywords, semantic equivalents, or mismatches.`;

  const response = await ai.models.generateContent({
    model: GEMINI_TEXT_MODEL,
    contents: prompt,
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
  return {
    score: Math.max(0, Math.min(100, Math.round(parsed.score ?? 0))),
    comparison:
      parsed.comparison || 'Semantic description analysis completed.',
    aiPowered: true,
  };
}

export async function detectDuplicateReports(
  candidate: {
    type: 'lost' | 'found';
    itemName: string;
    category: string;
    color: string;
    description: string;
    city: string;
    country: string;
    date: string;
  },
  existingItems: ItemRecord[]
): Promise<DuplicateWarning[]> {
  const sameType = existingItems.filter(
    (item) =>
      item.type === candidate.type &&
      item.status !== 'closed' &&
      item.status !== 'expired' &&
      item.category === candidate.category &&
      item.city.trim().toLowerCase() === candidate.city.trim().toLowerCase()
  );

  if (sameType.length === 0) return [];

  const warnings: DuplicateWarning[] = [];

  for (const item of sameType.slice(0, 6)) {
    const dayDiff = Math.abs(
      (new Date(candidate.date).getTime() - new Date(item.date).getTime()) /
        (1000 * 60 * 60 * 24)
    );
    if (dayDiff > 10) continue;

    if (isGeminiConfigured()) {
      try {
        const ai = getGeminiClient();
        const res = await ai.models.generateContent({
          model: GEMINI_TEXT_MODEL,
          contents: `Could these two ${candidate.type} reports describe the exact same duplicate filing?
Report A (New): "${candidate.itemName}" (${candidate.color}) - ${candidate.description} in ${candidate.city} on ${candidate.date}.
Report B (Existing): "${item.itemName}" (${item.color}) - ${item.description} in ${item.city} on ${item.date}.
Return JSON with similarityScore (0-100) and reason (1 short sentence).`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                similarityScore: { type: Type.INTEGER },
                reason: { type: Type.STRING },
              },
            },
          },
        });
        const parsed = JSON.parse((res.text ?? '{}').trim()) as {
          similarityScore?: number;
          reason?: string;
        };
        const score = Math.round(parsed.similarityScore ?? 0);
        if (score >= 70) {
          warnings.push({
            itemId: item.id,
            itemName: item.itemName,
            city: item.city,
            date: item.date,
            similarityScore: score,
            reason:
              parsed.reason ||
              'Similar item name, description, city, and date already exist.',
          });
        }
      } catch {
        // Ignore single comparison error during pre-check
      }
    } else {
      const sameName =
        item.itemName.trim().toLowerCase() === candidate.itemName.trim().toLowerCase();
      const sameColor =
        item.color.trim().toLowerCase() === candidate.color.trim().toLowerCase();
      if (sameName && sameColor && dayDiff <= 3) {
        warnings.push({
          itemId: item.id,
          itemName: item.itemName,
          city: item.city,
          date: item.date,
          similarityScore: 85,
          reason: 'Matching item name, category, color, city, and nearby date.',
        });
      }
    }
  }

  return warnings.sort((a, b) => b.similarityScore - a.similarityScore);
}

export async function translateTextWithAI(
  itemName: string,
  description: string,
  uniqueFeatures: string,
  targetLanguage: LanguageCode
): Promise<{
  translatedName: string;
  translatedDescription: string;
  translatedFeatures: string;
  language: LanguageCode;
}> {
  const ai = getGeminiClient();
  const targetLangName = LANGUAGE_NAMES[targetLanguage] || 'English';

  const response = await ai.models.generateContent({
    model: GEMINI_TEXT_MODEL,
    contents: `Translate the following lost-and-found item details accurately into ${targetLangName}. Preserve physical details, brands, and colors accurately.
Name: ${itemName}
Description: ${description}
Unique features: ${uniqueFeatures || 'None'}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          translatedName: { type: Type.STRING },
          translatedDescription: { type: Type.STRING },
          translatedFeatures: { type: Type.STRING },
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    translatedName?: string;
    translatedDescription?: string;
    translatedFeatures?: string;
  };

  return {
    translatedName: parsed.translatedName || itemName,
    translatedDescription: parsed.translatedDescription || description,
    translatedFeatures: parsed.translatedFeatures || uniqueFeatures,
    language: targetLanguage,
  };
}
