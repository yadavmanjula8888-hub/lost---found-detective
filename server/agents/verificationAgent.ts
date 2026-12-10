import { Type } from '@google/genai';
import type { ItemRecord } from '../../shared/types.ts';
import { GEMINI_TEXT_MODEL, getGeminiClient, isGeminiConfigured } from './geminiClient.ts';

export async function generateVerificationQuestions(
  lostItem: ItemRecord,
  foundItem: ItemRecord
): Promise<string[]> {
  const defaultQuestions = [
    `Can you describe any unique physical mark, scratch, or inside detail on the ${foundItem.itemName} that was not listed publicly?`,
    `What is the exact brand, model, or material of the item, and where inside or on it would an identifying mark be found?`,
    `Can you provide any additional private identifying details (such as contents, lock screen, initials, or serial info) to assist human review?`,
  ];

  if (!isGeminiConfigured()) {
    return defaultQuestions;
  }

  try {
    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: GEMINI_TEXT_MODEL,
      contents: `Generate 3 concise, fair ownership verification questions for a person claiming a found "${foundItem.itemName}" (${foundItem.category}).
Found description: "${foundItem.description}".
Private finder hint (NEVER reveal or quote this hint in the questions): "${foundItem.privateVerificationHint || foundItem.uniqueFeatures || 'None'}".
Lost description: "${lostItem.description}".
Return JSON with a "questions" array of exactly 3 plain-language questions.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
        },
      },
    });
    const parsed = JSON.parse((response.text ?? '{}').trim()) as { questions?: string[] };
    if (Array.isArray(parsed.questions) && parsed.questions.length >= 2) {
      return parsed.questions.slice(0, 3);
    }
  } catch {
    // Use structured fallback questions cleanly
  }

  return defaultQuestions;
}

export async function evaluateVerificationAnswers(
  lostItem: ItemRecord,
  foundItem: ItemRecord,
  questions: string[],
  answers: string[]
): Promise<{
  assessment: string;
  inconsistencyFlags: string[];
}> {
  const qaText = questions
    .map((q, idx) => `Q${idx + 1}: ${q}\nA${idx + 1}: ${answers[idx] || '(No answer)'}`)
    .join('\n\n');

  if (!isGeminiConfigured()) {
    const incomplete = answers.filter((a) => !a || a.trim().length < 5).length;
    const flags: string[] = [];
    if (incomplete > 0) {
      flags.push(`${incomplete} answer(s) appear brief or incomplete.`);
    }
    return {
      assessment:
        'Verification answers recorded and routed for authorized human administrator review. (GEMINI_API_KEY not configured for AI consistency check.)',
      inconsistencyFlags: flags,
    };
  }

  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: GEMINI_TEXT_MODEL,
    contents: `Review these ownership verification answers for an authorized human administrator.
Important: Do NOT declare ownership proven. Your job is strictly to summarize consistency and highlight any incomplete or conflicting answers.

Found Item Record:
- Name: ${foundItem.itemName}
- Brand: ${foundItem.brand || 'Unknown'}
- Color: ${foundItem.color}
- Unique Features: ${foundItem.uniqueFeatures || 'None'}
- Private Verification Hint: ${foundItem.privateVerificationHint || 'None'}

Lost Item Record:
- Name: ${lostItem.itemName}
- Brand: ${lostItem.brand || 'Unknown'}
- Private Verification Hint: ${lostItem.privateVerificationHint || 'None'}

Claimant Answers:
${qaText}

Return JSON with:
- assessment: 2-3 sentences summarizing alignment vs gaps for the human reviewer
- inconsistencyFlags: array of short flag strings (empty array if answers are consistent and thorough).`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          assessment: { type: Type.STRING },
          inconsistencyFlags: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    assessment?: string;
    inconsistencyFlags?: string[];
  };

  return {
    assessment:
      parsed.assessment ||
      'Answers evaluated and queued for authorized human review.',
    inconsistencyFlags: Array.isArray(parsed.inconsistencyFlags)
      ? parsed.inconsistencyFlags
      : [],
  };
}
