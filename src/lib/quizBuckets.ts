import { createHash } from 'crypto';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { QuizBucketItem, QuizItemType } from '@/types/vocu';

export const QUIZ_BUCKET_SIZE = 200;

interface QuizBucketDoc {
  bucketIndex: number;
  items: QuizBucketItem[];
  updatedAt: number;
}

export function computeQuestionHash(params: {
  deckId: string;
  type: QuizItemType;
  question: string;
  answer: string;
}): string {
  const normalized = [
    params.deckId.trim(),
    params.type.trim().toLowerCase(),
    params.question.trim().toLowerCase().replace(/\s+/g, ' '),
    params.answer.trim().toLowerCase().replace(/\s+/g, ' '),
  ].join('|');
  return createHash('sha256').update(normalized).digest('hex').slice(0, 24);
}

export async function loadQuizBucketsRaw(syncId: string): Promise<QuizBucketDoc[]> {
  if (!syncId.trim()) return [];
  try {
    const colRef = collection(db, 'vocu_users', syncId.trim(), 'quiz_buckets');
    const snap = await getDocs(colRef);
    const buckets: QuizBucketDoc[] = [];
    snap.forEach((d) => {
      const data = d.data() as Partial<QuizBucketDoc>;
      const idx =
        typeof data.bucketIndex === 'number'
          ? data.bucketIndex
          : Number(d.id.replace(/^bucket_/, '')) || 0;
      buckets.push({
        bucketIndex: idx,
        items: Array.isArray(data.items) ? (data.items as QuizBucketItem[]) : [],
        updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : 0,
      });
    });
    buckets.sort((a, b) => a.bucketIndex - b.bucketIndex);
    return buckets;
  } catch (err) {
    console.warn('Failed to load quiz_buckets:', err);
    return [];
  }
}

export async function loadAllQuizItems(syncId: string): Promise<QuizBucketItem[]> {
  const buckets = await loadQuizBucketsRaw(syncId);
  return buckets.flatMap((b) => b.items);
}

export async function pushQuizItemsToBuckets(
  syncId: string,
  incomingItems: QuizBucketItem[],
  dryRun = false
): Promise<{
  addedCount: number;
  skippedDuplicateCount: number;
  totalCount: number;
  bucketsWritten: number;
  addedItems: QuizBucketItem[];
  skippedHashes: string[];
}> {
  const existingBuckets = await loadQuizBucketsRaw(syncId);
  const existingHashes = new Set<string>();
  for (const b of existingBuckets) {
    for (const item of b.items) {
      if (item.questionHash) existingHashes.add(item.questionHash);
    }
  }

  const addedItems: QuizBucketItem[] = [];
  const skippedHashes: string[] = [];

  for (const item of incomingItems) {
    if (existingHashes.has(item.questionHash)) {
      skippedHashes.push(item.questionHash);
      continue;
    }
    existingHashes.add(item.questionHash);
    addedItems.push(item);
  }

  if (addedItems.length === 0) {
    const totalCount = existingBuckets.reduce((sum, b) => sum + b.items.length, 0);
    return {
      addedCount: 0,
      skippedDuplicateCount: skippedHashes.length,
      totalCount,
      bucketsWritten: 0,
      addedItems: [],
      skippedHashes,
    };
  }

  // Pack addedItems into existing last bucket (if < QUIZ_BUCKET_SIZE) and new buckets
  const modifiedBuckets = new Map<number, QuizBucketItem[]>();
  let currentBucketIndex =
    existingBuckets.length > 0 ? existingBuckets[existingBuckets.length - 1].bucketIndex : 0;
  let currentItems: QuizBucketItem[] =
    existingBuckets.length > 0 ? [...existingBuckets[existingBuckets.length - 1].items] : [];

  for (const item of addedItems) {
    if (currentItems.length >= QUIZ_BUCKET_SIZE) {
      modifiedBuckets.set(currentBucketIndex, currentItems);
      currentBucketIndex += 1;
      currentItems = [];
    }
    currentItems.push(item);
    modifiedBuckets.set(currentBucketIndex, currentItems);
  }

  if (!dryRun && syncId.trim()) {
    const now = Date.now();
    for (const [bucketIndex, items] of modifiedBuckets.entries()) {
      const ref = doc(db, 'vocu_users', syncId.trim(), 'quiz_buckets', `bucket_${bucketIndex}`);
      await setDoc(ref, {
        bucketIndex,
        items,
        updatedAt: now,
      });
    }
  }

  const previousTotal = existingBuckets.reduce((sum, b) => sum + b.items.length, 0);
  return {
    addedCount: addedItems.length,
    skippedDuplicateCount: skippedHashes.length,
    totalCount: previousTotal + addedItems.length,
    bucketsWritten: dryRun ? 0 : modifiedBuckets.size,
    addedItems,
    skippedHashes,
  };
}
