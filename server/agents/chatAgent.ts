import type { Content } from '@google/genai';
import type { ItemRecord, LanguageCode } from '../../shared/types.ts';
import { GEMINI_TEXT_MODEL, getGeminiClient } from './geminiClient.ts';

export interface ChatTurnInput {
  role: 'user' | 'assistant';
  text: string;
}

export interface ChatSuggestedItem {
  id: string;
  type: 'lost' | 'found';
  itemName: string;
  category: string;
  color: string;
  city: string;
  country: string;
  date: string;
}

export interface DetectiveChatResult {
  reply: string;
  suggestedItems: ChatSuggestedItem[];
}

const LANGUAGE_NAMES: Record<LanguageCode, string> = {
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  hi: 'Hindi',
  de: 'German',
};

function findRelevantPublicItems(queryText: string, publicItems: ItemRecord[]): ChatSuggestedItem[] {
  const tokens = queryText
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);

  if (tokens.length === 0) return [];

  const scored = publicItems
    .filter((item) => item.status !== 'expired' && item.status !== 'closed')
    .map((item) => {
      const haystack =
        `${item.type} ${item.itemName} ${item.category} ${item.color} ${item.brand} ${item.description} ${item.uniqueFeatures} ${item.city} ${item.country} ${item.location}`.toLowerCase();
      let hits = 0;
      for (const tok of tokens) {
        if (haystack.includes(tok)) hits++;
      }
      return { item, hits };
    })
    .filter((entry) => entry.hits > 0)
    .sort((a, b) => b.hits - a.hits || b.item.createdAt.localeCompare(a.item.createdAt))
    .slice(0, 3);

  return scored.map(({ item }) => ({
    id: item.id,
    type: item.type,
    itemName: item.itemName,
    category: item.category,
    color: item.color,
    city: item.city,
    country: item.country,
    date: item.date,
  }));
}

export async function runDetectiveChat(
  messages: ChatTurnInput[],
  publicItems: ItemRecord[],
  language: LanguageCode = 'en'
): Promise<DetectiveChatResult> {
  const ai = getGeminiClient();

  const latestUserMessage =
    [...messages].reverse().find((m) => m.role === 'user')?.text ?? '';

  const catalogDigest = publicItems
    .filter((i) => i.status !== 'expired' && i.status !== 'closed')
    .slice(0, 30)
    .map(
      (i) =>
        `[${i.type.toUpperCase()} | ${i.id}] "${i.itemName}" (${i.category}, color: ${i.color}${i.brand ? `, brand: ${i.brand}` : ''}) at ${i.location}, ${i.city}, ${i.country} on ${i.date} — status: ${i.status}. Summary: ${i.description.slice(0, 140)}`
    )
    .join('\n');

  const systemInstruction = `You are the helpful, concise assistant for "The Lost & Found Detective", a global AI-powered Lost & Found platform.
Respond in ${LANGUAGE_NAMES[language] || 'English'}.
Keep answers practical, clear, and concise (2–5 short sentences unless listing specific items).
Platform facts you must follow strictly:
- Users can immediately Report Lost Item, Report Found Item, Search Items, inspect AI Matches (40% image + 30% description + 20% location + 10% date), Verify Ownership, send Safe Contact Requests, and manage items in Dashboard without signing in.
- Privacy safeguard: NEVER invent or reveal private verification hints, email addresses, or phone numbers. Handover always requires human verification/admin review and safe public counter pickup.
- Only cite items from the live public listings below. If no matching item is listed, advise the user to submit a Lost/Found report with a photo and private verification hint so AI matching runs automatically.

Live public listings:
${catalogDigest || 'No active listings currently.'}`;

  const contents: Content[] = messages.slice(-12).map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.text }],
  }));

  const response = await ai.models.generateContent({
    model: GEMINI_TEXT_MODEL,
    contents,
    config: {
      systemInstruction,
    },
  });

  const reply = (response.text ?? '').trim();
  if (!reply) {
    throw new Error('Empty response returned from Gemini.');
  }

  const suggestedItems = findRelevantPublicItems(latestUserMessage, publicItems);
  return { reply, suggestedItems };
}
