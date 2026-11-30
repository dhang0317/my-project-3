import { QuizMode, QuizQuestion, VocabWord } from '@/types/vocu';

export type WordWithDeck = VocabWord & { deckId: string; deckName: string };

export function normalizePosCategory(pos?: string): string {
  const p = (pos || '').toLowerCase().trim();
  if (!p) return 'other';
  if (p.includes('n.f') || p.includes('nf') || p === 'f.') return 'noun_f';
  if (p.includes('n.m') || p.includes('nm') || p === 'm.') return 'noun_m';
  if (p.startsWith('n')) return 'noun';
  if (p.startsWith('v')) return 'verb';
  if (p.startsWith('adj')) return 'adj';
  if (p.startsWith('adv')) return 'adv';
  if (p.startsWith('prep') || p.startsWith('prép')) return 'prep';
  if (p.startsWith('conj')) return 'conj';
  return p;
}

export function selectSmartDistractors(
  target: WordWithDeck,
  primaryPool: WordWithDeck[],
  fallbackPool: WordWithDeck[] = [],
  count = 3
): WordWithDeck[] {
  const seenWords = new Set<string>([target.word.trim().toLowerCase()]);
  const combined: WordWithDeck[] = [];

  for (const item of [...primaryPool, ...fallbackPool]) {
    const key = item.word.trim().toLowerCase();
    if (item.id !== target.id && !seenWords.has(key)) {
      seenWords.add(key);
      combined.push(item);
    }
  }

  const targetCat = normalizePosCategory(target.pos);
  const targetBroad = targetCat.startsWith('noun') ? 'noun' : targetCat;

  // Tier 1: exact POS match (e.g. n.f. with n.f.) in primary pool
  const primaryIds = new Set(primaryPool.map((w) => w.id));
  const tier1 = combined.filter(
    (w) => primaryIds.has(w.id) && normalizePosCategory(w.pos) === targetCat
  );
  // Tier 2: broad POS match (e.g. any noun) in primary pool
  const tier2 = combined.filter(
    (w) =>
      primaryIds.has(w.id) &&
      normalizePosCategory(w.pos) !== targetCat &&
      (normalizePosCategory(w.pos).startsWith('noun') ? 'noun' : normalizePosCategory(w.pos)) ===
        targetBroad
  );
  // Tier 3: exact or broad POS match from fallback pool (other decks)
  const tier3 = combined.filter(
    (w) =>
      !primaryIds.has(w.id) &&
      (normalizePosCategory(w.pos) === targetCat ||
        (normalizePosCategory(w.pos).startsWith('noun') ? 'noun' : normalizePosCategory(w.pos)) ===
          targetBroad)
  );
  // Tier 4: remaining words in primary pool, then fallback pool
  const usedIds = new Set([...tier1, ...tier2, ...tier3].map((w) => w.id));
  const tier4 = combined.filter((w) => !usedIds.has(w.id));

  const shuffle = <T,>(arr: T[]) => [...arr].sort(() => Math.random() - 0.5);
  const ordered = [...shuffle(tier1), ...shuffle(tier2), ...shuffle(tier3), ...shuffle(tier4)];

  return ordered.slice(0, count);
}

export function generateDynamicQuestion(
  pool: WordWithDeck[],
  mode: QuizMode,
  recentIds: string[],
  fallbackPool: WordWithDeck[] = []
): QuizQuestion | null {
  const candidatesPool =
    mode === 'cloze'
      ? pool.filter((w) => w.example && w.example.trim().length > 0)
      : pool;
  const effectivePool = candidatesPool.length > 0 ? candidatesPool : pool;

  if (effectivePool.length === 0) return null;

  const cooldown = Math.min(Math.floor(effectivePool.length / 2), 6);
  const blocked = new Set(recentIds.slice(-cooldown));
  let candidates = effectivePool.filter((w) => !blocked.has(w.id));
  if (candidates.length === 0) candidates = effectivePool;

  const weighted = candidates.map((w) => {
    const score = (w.wrong + 1) * 2 - w.correct * 0.5;
    return { w, weight: Math.max(0.4, score) };
  });

  const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0);
  let r = Math.random() * totalWeight;
  let target = weighted[0].w;
  for (const item of weighted) {
    r -= item.weight;
    if (r <= 0) {
      target = item.w;
      break;
    }
  }

  const distractors = selectSmartDistractors(target, pool, fallbackPool, 3);
  const options = [target, ...distractors].sort(() => Math.random() - 0.5);

  return {
    target,
    options,
    mode,
  };
}
