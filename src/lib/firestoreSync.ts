import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from './firebase';
import { CustomQuestion, Deck, QuizHistoryItem, UserProfile } from '@/types/vocu';

export interface CloudVocuData {
  decks: Deck[];
  history: QuizHistoryItem[];
  profile: UserProfile;
  customQuestions?: CustomQuestion[];
  updatedAt: number;
}

export async function loadFromFirestore(syncId: string): Promise<CloudVocuData | null> {
  if (!syncId.trim()) return null;
  try {
    const ref = doc(db, 'vocu_users', syncId.trim());
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as CloudVocuData;
    }
    return null;
  } catch (err) {
    console.warn('Firestore load failed:', err);
    return null;
  }
}

export async function saveToFirestore(syncId: string, data: CloudVocuData): Promise<boolean> {
  if (!syncId.trim()) return false;
  try {
    const ref = doc(db, 'vocu_users', syncId.trim());
    await setDoc(ref, data, { merge: true });
    return true;
  } catch (err) {
    console.warn('Firestore save failed:', err);
    return false;
  }
}

export function subscribeToFirestore(
  syncId: string,
  onData: (data: CloudVocuData) => void,
  onStatus?: (status: 'synced' | 'error') => void
): () => void {
  if (!syncId.trim()) {
    onStatus?.('synced');
    return () => {};
  }
  const ref = doc(db, 'vocu_users', syncId.trim());
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        onData(snap.data() as CloudVocuData);
      }
      onStatus?.('synced');
    },
    (err) => {
      console.warn('Firestore snapshot error:', err);
      onStatus?.('error');
    }
  );
}
