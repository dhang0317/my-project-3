import { VocabWord } from '@/types/vocu';

export function parseVocabText(raw: string): Omit<VocabWord, 'id' | 'correct' | 'wrong' | 'lastReviewed'>[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  // Try JSON first
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed) ? parsed : parsed.words ?? [];
      return arr
        .filter((item: Record<string, unknown>) => item.word && item.meaning)
        .map((item: Record<string, unknown>) => ({
          word: String(item.word).trim(),
          ipa: item.ipa ? String(item.ipa).trim() : '',
          pos: item.pos ? String(item.pos).trim() : 'n.',
          meaning: String(item.meaning).trim(),
          example: item.example ? String(item.example).trim() : '',
          exampleZh: item.exampleZh ? String(item.exampleZh).trim() : '',
        }));
    } catch {
      // Fall through to line-based parsing
    }
  }

  // Line-based CSV/TSV/dash parsing: "word, meaning, pos, ipa" or "word - meaning"
  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const results: Omit<VocabWord, 'id' | 'correct' | 'wrong' | 'lastReviewed'>[] = [];

  for (const line of lines) {
    const parts = line.includes('\t')
      ? line.split('\t')
      : line.includes(',')
      ? line.split(',')
      : line.split(/\s+[-–—]\s+/);

    if (parts.length >= 2) {
      results.push({
        word: parts[0].trim(),
        meaning: parts[1].trim(),
        pos: parts[2]?.trim() || 'n.',
        ipa: parts[3]?.trim() || '',
        example: parts[4]?.trim() || '',
        exampleZh: parts[5]?.trim() || '',
      });
    }
  }

  return results;
}
