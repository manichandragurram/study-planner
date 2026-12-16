import { Topic } from '../types/planner';

const GEMINI_KEY_STORAGE = 'studypulse_gemini_key_v1';

export function getGeminiApiKey(): string {
  const envKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (envKey) return envKey;
  try {
    return localStorage.getItem(GEMINI_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function saveGeminiApiKey(key: string): void {
  if (!key.trim()) {
    localStorage.removeItem(GEMINI_KEY_STORAGE);
  } else {
    localStorage.setItem(GEMINI_KEY_STORAGE, key.trim());
  }
}

export interface ParsedSyllabusTopic {
  title: string;
  estimatedHours: number;
  difficulty: 1 | 2 | 3 | 4 | 5;
  confidence: 1 | 2 | 3 | 4 | 5;
  notes?: string;
}

export async function parseSyllabusText(
  rawText: string,
  subjectName: string
): Promise<{ topics: ParsedSyllabusTopic[]; source: 'gemini' | 'local-parser' }> {
  const apiKey = getGeminiApiKey();

  if (apiKey) {
    try {
      const prompt = `Extract structured study topics for the subject "${subjectName}" from this syllabus text. Return ONLY a valid JSON array of objects with keys: "title" (string), "estimatedHours" (number between 0.5 and 12), "difficulty" (integer 1-5), "confidence" (integer 1-5, default 3), "notes" (short string).

Syllabus text:
${rawText}`;

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        }
      );

      if (resp.ok) {
        const data = await resp.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          const parsed = JSON.parse(text) as Array<Partial<ParsedSyllabusTopic>>;
          if (Array.isArray(parsed) && parsed.length > 0) {
            return {
              source: 'gemini',
              topics: parsed.map((item) => ({
                title: String(item.title || 'Untitled Topic').trim(),
                estimatedHours: Math.max(0.5, Math.min(20, Number(item.estimatedHours) || 3)),
                difficulty: clampRating(item.difficulty ?? 3),
                confidence: clampRating(item.confidence ?? 3),
                notes: item.notes ? String(item.notes) : undefined,
              })),
            };
          }
        }
      }
    } catch {
      // Fallback cleanly to deterministic local parser
    }
  }

  return {
    source: 'local-parser',
    topics: parseSyllabusLocally(rawText),
  };
}

function clampRating(val: number): 1 | 2 | 3 | 4 | 5 {
  const n = Math.round(Number(val) || 3);
  return Math.max(1, Math.min(5, n)) as 1 | 2 | 3 | 4 | 5;
}

export function parseSyllabusLocally(rawText: string): ParsedSyllabusTopic[] {
  const lines = rawText
    .split(/\r?\n|;/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((l) => l.length >= 3);

  return lines.map((line) => {
    // Support optional hints like "Dynamic Programming (5h, hard)" or "Trees - 3h"
    const hoursMatch = line.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours?)/i);
    const estimatedHours = hoursMatch
      ? Math.max(0.5, Math.min(24, parseFloat(hoursMatch[1])))
      : 3;

    let difficulty: 1 | 2 | 3 | 4 | 5 = 3;
    if (/hard|difficult|advanced|complex|proof|dp|dynamic programming/i.test(line)) {
      difficulty = 5;
    } else if (/medium|moderate/i.test(line)) {
      difficulty = 3;
    } else if (/easy|intro|basics|overview/i.test(line)) {
      difficulty = 2;
    }

    const cleanTitle = line
      .replace(/\(?\d+(?:\.\d+)?\s*(?:h|hr|hrs|hours?)\)?/gi, '')
      .replace(/\((?:hard|medium|easy)\)/gi, '')
      .replace(/\s*[-–,]\s*$/, '')
      .trim();

    return {
      title: cleanTitle || line,
      estimatedHours,
      difficulty,
      confidence: 3,
    };
  });
}

export function toTopicObjects(
  parsed: ParsedSyllabusTopic[],
  subjectId: string
): Topic[] {
  return parsed.map((p, idx) => ({
    id: `t-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    subjectId,
    title: p.title,
    estimatedHours: p.estimatedHours,
    completedHours: 0,
    difficulty: p.difficulty,
    confidence: p.confidence,
    status: 'pending',
    notes: p.notes,
  }));
}
