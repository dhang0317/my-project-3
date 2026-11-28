import { QuizMode, QuizQuestion, VocabWord } from '@/types/vocu';

type WordWithDeck = VocabWord & { deckId: string; deckName: string };

export function generateDynamicQuestion(
  pool: WordWithDeck[],
  mode: QuizMode,
  recentIds: string[]
): QuizQuestion | null {
  if (pool.length === 0) return null;

  const cooldown = Math.min(Math.floor(pool.length / 2), 6);
  const blocked = new Set(recentIds.slice(-cooldown));
  let candidates = pool.filter((w) => !blocked.has(w.id));
  if (candidates.length === 0) candidates = pool;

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

  const others = pool.filter((w) => w.id !== target.id);
  const distractors = [...others].sort(() => Math.random() - 0.5).slice(0, 3);
  const options = [target, ...distractors].sort(() => Math.random() - 0.5);

  return {
    target,
    options,
    mode,
  };
}
