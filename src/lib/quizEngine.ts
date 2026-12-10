import { QuizMode, QuizQuestion, VocabWord } from '@/types/vocu';
import { isMultiWordPhrase, makeClozeWithMeta } from './masking';

export type WordWithDeck = VocabWord & { deckId: string; deckName: string };

export interface GenerateQuestionOptions {
  prioritizeWeakness?: boolean;
  mixGenderDistractors?: boolean;
}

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

export function selectGenderAgreementDistractors(
  target: WordWithDeck,
  primaryPool: WordWithDeck[],
  fallbackPool: WordWithDeck[] = [],
  count = 3
): WordWithDeck[] {
  const targetCat = normalizePosCategory(target.pos);
  const oppositeCat =
    targetCat === 'noun_f' ? 'noun_m' : targetCat === 'noun_m' ? 'noun_f' : null;

  if (!oppositeCat) {
    return selectSmartDistractors(target, primaryPool, fallbackPool, count);
  }

  const seenWords = new Set<string>([target.word.trim().toLowerCase()]);
  const combined: WordWithDeck[] = [];

  for (const item of [...primaryPool, ...fallbackPool]) {
    const key = item.word.trim().toLowerCase();
    if (item.id !== target.id && !seenWords.has(key)) {
      seenWords.add(key);
      combined.push(item);
    }
  }

  const primaryIds = new Set(primaryPool.map((w) => w.id));
  const shuffle = <T,>(arr: T[]) => [...arr].sort(() => Math.random() - 0.5);

  // Prioritize opposite-gender nouns from primary pool, then fallback pool, then same-gender nouns
  const oppositePrimary = shuffle(
    combined.filter((w) => primaryIds.has(w.id) && normalizePosCategory(w.pos) === oppositeCat)
  );
  const oppositeFallback = shuffle(
    combined.filter((w) => !primaryIds.has(w.id) && normalizePosCategory(w.pos) === oppositeCat)
  );
  const sameGenderPrimary = shuffle(
    combined.filter((w) => primaryIds.has(w.id) && normalizePosCategory(w.pos) === targetCat)
  );

  // Aim for at least 2 opposite-gender distractors + 1 same-gender (or all opposite if available)
  const picked: WordWithDeck[] = [];
  const used = new Set<string>();
  const takeFrom = (list: WordWithDeck[], maxToTake: number) => {
    let taken = 0;
    for (const item of list) {
      if (picked.length >= count || taken >= maxToTake) break;
      if (!used.has(item.id)) {
        used.add(item.id);
        picked.push(item);
        taken++;
      }
    }
  };

  takeFrom([...oppositePrimary, ...oppositeFallback], Math.max(2, count - 1));
  takeFrom(sameGenderPrimary, count - picked.length);
  if (picked.length < count) {
    const fallback = selectSmartDistractors(target, primaryPool, fallbackPool, count + picked.length);
    takeFrom(fallback, count - picked.length);
  }

  return picked.slice(0, count);
}

export function generateDynamicQuestion(
  pool: WordWithDeck[],
  mode: QuizMode,
  recentIds: string[],
  fallbackPool: WordWithDeck[] = [],
  options: GenerateQuestionOptions = {}
): QuizQuestion | null {
  const { prioritizeWeakness = true, mixGenderDistractors = false } = options;

  let effectivePool = pool;

  if (mode === 'cloze' || mode === 'gender-agreement') {
    const withMatchedCloze = pool.filter(
      (w) => w.example && w.example.trim().length > 0 && makeClozeWithMeta(w.example, w.word).matched
    );
    if (mode === 'gender-agreement') {
      const genderedMatched = withMatchedCloze.filter((w) => {
        const cat = normalizePosCategory(w.pos);
        return cat === 'noun_f' || cat === 'noun_m';
      });
      if (genderedMatched.length > 0) {
        effectivePool = genderedMatched;
      } else if (withMatchedCloze.length > 0) {
        effectivePool = withMatchedCloze;
      } else {
        const withExample = pool.filter((w) => w.example && w.example.trim().length > 0);
        effectivePool = withExample.length > 0 ? withExample : pool;
      }
    } else if (withMatchedCloze.length > 0) {
      effectivePool = withMatchedCloze;
    } else {
      const withExample = pool.filter((w) => w.example && w.example.trim().length > 0);
      effectivePool = withExample.length > 0 ? withExample : pool;
    }
  } else if (mode === 'hint-fill') {
    const singleWords = pool.filter((w) => !isMultiWordPhrase(w.word));
    effectivePool = singleWords.length > 0 ? singleWords : pool;
  }

  if (effectivePool.length === 0) return null;

  const cooldown = Math.min(Math.floor(effectivePool.length / 2), 6);
  const blocked = new Set(recentIds.slice(-cooldown));
  let candidates = effectivePool.filter((w) => !blocked.has(w.id));
  if (candidates.length === 0) candidates = effectivePool;

  let target: WordWithDeck;
  if (prioritizeWeakness) {
    const weighted = candidates.map((w) => {
      const score = (w.wrong + 1) * 2 - w.correct * 0.5;
      return { w, weight: Math.max(0.4, score) };
    });

    const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0);
    let r = Math.random() * totalWeight;
    target = weighted[0].w;
    for (const item of weighted) {
      r -= item.weight;
      if (r <= 0) {
        target = item.w;
        break;
      }
    }
  } else {
    target = candidates[Math.floor(Math.random() * candidates.length)];
  }

  const useGenderMix = mode === 'gender-agreement' || mixGenderDistractors;
  const distractors = useGenderMix
    ? selectGenderAgreementDistractors(target, pool, fallbackPool, 3)
    : selectSmartDistractors(target, pool, fallbackPool, 3);
  const quizOptions = [target, ...distractors].sort(() => Math.random() - 0.5);

  return {
    target,
    options: quizOptions,
    mode,
  };
}
