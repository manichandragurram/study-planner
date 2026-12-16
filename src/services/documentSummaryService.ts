import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { DocumentSummary, SuggestedStudyTopic } from '../types/planner';
import { getGeminiApiKey } from './geminiService';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ExtractedDocument {
  text: string;
  pageCount?: number;
  base64Pdf?: string;
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'this', 'that', 'these', 'those', 'it', 'its', 'they', 'their', 'we', 'our',
  'you', 'your', 'can', 'could', 'will', 'would', 'should', 'may', 'might',
  'have', 'has', 'had', 'do', 'does', 'did', 'not', 'no', 'if', 'then', 'than',
  'which', 'who', 'whom', 'what', 'when', 'where', 'why', 'how', 'all', 'each',
  'more', 'most', 'other', 'some', 'such', 'into', 'over', 'also', 'very',
]);

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export async function extractTextFromFile(file: File): Promise<ExtractedDocument> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
    const buffer = await file.arrayBuffer();
    const copyForBase64 = buffer.slice(0);
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
    const pdf = await loadingTask.promise;
    const pages: string[] = [];

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const strings = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .filter(Boolean);
      pages.push(strings.join(' '));
    }

    const joined = pages.join('\n\n').trim();
    return {
      text: joined,
      pageCount: pdf.numPages,
      base64Pdf: joined.length < 150 ? arrayBufferToBase64(copyForBase64) : undefined,
    };
  }

  const rawText = await file.text();
  if (lower.endsWith('.json')) {
    try {
      const parsed = JSON.parse(rawText);
      return { text: JSON.stringify(parsed, null, 2) };
    } catch {
      return { text: rawText };
    }
  }

  return { text: rawText };
}

function clampDifficulty(val: unknown): 1 | 2 | 3 | 4 | 5 {
  const n = Math.round(Number(val) || 3);
  return Math.max(1, Math.min(5, n)) as 1 | 2 | 3 | 4 | 5;
}

export function summarizeLocally(
  rawText: string,
  fileName: string
): Omit<
  DocumentSummary,
  'id' | 'fileName' | 'fileSizeBytes' | 'fileType' | 'createdAt' | 'pageCount' | 'subjectId'
> {
  const cleaned = rawText
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const words = cleaned.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 220));

  if (!cleaned) {
    return {
      wordCount: 0,
      readingMinutes: 1,
      tldr: `No extractable text was found in "${fileName}". If this is a scanned PDF, add a Gemini API key in Settings for multimodal OCR summarization.`,
      keyPoints: ['Document appears empty or image-only.'],
      examFocus: ['Upload a text-based PDF, Markdown, or TXT file, or enable Gemini OCR.'],
      suggestedTopics: [],
      source: 'local-extractive',
      rawExcerpt: '',
    };
  }

  // Build word frequency table
  const freq = new Map<string, number>();
  for (const w of words) {
    const token = w.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (token.length < 3 || STOPWORDS.has(token)) continue;
    freq.set(token, (freq.get(token) ?? 0) + 1);
  }

  // Split into meaningful sentences
  const sentences = cleaned
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(/^[-*•#\d.)\s]+/, '').trim())
    .filter((s) => s.length >= 25 && s.length <= 380);

  const scored = sentences.map((sentence, idx) => {
    const tokens = sentence
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.replace(/[^a-z0-9]/g, ''))
      .filter((t) => t.length >= 3 && !STOPWORDS.has(t));

    const tfSum = tokens.reduce((sum, t) => sum + (freq.get(t) ?? 0), 0);
    let score = tokens.length > 0 ? tfSum / Math.sqrt(tokens.length) : 0;

    // Academic/exam signal boost
    if (
      /\b(define|definition|theorem|algorithm|formula|complexity|equation|principle|key|note|exam|important|therefore|thus|summary|advantage|limitation)\b/i.test(
        sentence
      )
    ) {
      score *= 1.35;
    }
    // Slight preference for early framing sentences
    if (idx < 3) score *= 1.15;

    return { sentence, idx, score };
  });

  const topForTldr = [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .sort((a, b) => a.idx - b.idx)
    .map((s) => s.sentence);

  const tldr =
    topForTldr.length > 0
      ? topForTldr.join(' ')
      : cleaned.slice(0, 280) + (cleaned.length > 280 ? '…' : '');

  const keyPoints = [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .sort((a, b) => a.idx - b.idx)
    .map((s) => s.sentence);

  // Exam focus: formulas, definitions, comparisons, or high-signal lines
  const examCandidates = sentences.filter((s) =>
    /(=|O\(|theorem|lemma|definition|versus|vs\.|tradeoff|complexity|must|always|never|formula|law)/i.test(
      s
    )
  );
  const examFocus = (examCandidates.length > 0 ? examCandidates : keyPoints).slice(0, 4);

  // Extract headings or topic candidates
  const headingLines = cleaned
    .split('\n')
    .map((l) => l.trim())
    .filter(
      (l) =>
        /^#{1,3}\s+/.test(l) ||
        /^(unit|chapter|module|lecture|topic|section)\s*\d*[:.\-\s]/i.test(l) ||
        (/^[A-Z][A-Za-z0-9\s,&:-]{4,55}$/.test(l) && !l.endsWith('.'))
    )
    .map((l) => l.replace(/^#{1,3}\s+/, '').trim());

  const uniqueHeadings = Array.from(new Set(headingLines)).slice(0, 5);
  const suggestedTopics: SuggestedStudyTopic[] =
    uniqueHeadings.length > 0
      ? uniqueHeadings.map((title) => ({
          title,
          estimatedHours: Math.max(1, Math.min(5, Math.round((wordCount / 700) * 2) / 2 || 2)),
          difficulty: /advanced|proof|dynamic|complex|quantum|transform/i.test(title)
            ? 4
            : 3,
        }))
      : [
          {
            title: fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
            estimatedHours: Math.max(1, Math.min(6, Math.ceil(wordCount / 600))),
            difficulty: 3,
          },
        ];

  return {
    wordCount,
    readingMinutes,
    tldr,
    keyPoints: keyPoints.length > 0 ? keyPoints : [tldr],
    examFocus,
    suggestedTopics,
    source: 'local-extractive',
    rawExcerpt: cleaned.slice(0, 500) + (cleaned.length > 500 ? '…' : ''),
  };
}

export async function summarizeUploadedDocument(
  file: File,
  subjectId?: string
): Promise<DocumentSummary> {
  const extracted = await extractTextFromFile(file);
  const apiKey = getGeminiApiKey();

  if (apiKey && (extracted.text.length > 40 || extracted.base64Pdf)) {
    try {
      const instruction = `You are an academic study assistant. Summarize this student document ("${file.name}") into a crisp, exam-ready brief.
Return ONLY valid JSON with this exact shape:
{
  "tldr": "2-3 sentence concise executive summary",
  "keyPoints": ["4 to 6 crisp bullet points covering core ideas"],
  "examFocus": ["3 to 5 high-yield definitions, formulas, or likely exam questions"],
  "suggestedTopics": [
    { "title": "Study topic name", "estimatedHours": 2.5, "difficulty": 3 }
  ]
}`;

      const parts: Array<Record<string, unknown>> = [{ text: instruction }];
      if (extracted.base64Pdf) {
        parts.push({
          inlineData: {
            mimeType: 'application/pdf',
            data: extracted.base64Pdf,
          },
        });
      } else {
        parts.push({ text: `Document content:\n${extracted.text.slice(0, 28000)}` });
      }

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        }
      );

      if (resp.ok) {
        const data = await resp.json();
        const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawJson) {
          const parsed = JSON.parse(rawJson) as {
            tldr?: string;
            keyPoints?: string[];
            examFocus?: string[];
            suggestedTopics?: Array<Partial<SuggestedStudyTopic>>;
          };
          const words = extracted.text.split(/\s+/).filter(Boolean).length;
          return {
            id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            fileName: file.name,
            fileSizeBytes: file.size,
            fileType: file.type || file.name.split('.').pop()?.toUpperCase() || 'DOC',
            wordCount: words,
            pageCount: extracted.pageCount,
            readingMinutes: Math.max(1, Math.ceil(words / 220)),
            tldr: String(parsed.tldr || 'Summary generated.'),
            keyPoints: Array.isArray(parsed.keyPoints)
              ? parsed.keyPoints.map(String).slice(0, 7)
              : [],
            examFocus: Array.isArray(parsed.examFocus)
              ? parsed.examFocus.map(String).slice(0, 5)
              : [],
            suggestedTopics: Array.isArray(parsed.suggestedTopics)
              ? parsed.suggestedTopics.slice(0, 6).map((t) => ({
                  title: String(t.title || 'Study Topic'),
                  estimatedHours: Math.max(0.5, Math.min(15, Number(t.estimatedHours) || 2)),
                  difficulty: clampDifficulty(t.difficulty),
                }))
              : [],
            source: 'gemini',
            subjectId,
            createdAt: new Date().toISOString(),
            rawExcerpt: extracted.text.slice(0, 500),
          };
        }
      }
    } catch {
      // Fallback cleanly to local extractive summary
    }
  }

  const local = summarizeLocally(extracted.text, file.name);
  return {
    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fileName: file.name,
    fileSizeBytes: file.size,
    fileType: file.type || file.name.split('.').pop()?.toUpperCase() || 'DOC',
    pageCount: extracted.pageCount,
    subjectId,
    createdAt: new Date().toISOString(),
    ...local,
  };
}
