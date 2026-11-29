// Today's chat with Kip, kept on this phone only (never on our server), so closing the chat by accident doesn't
// lose it. It comes back until midnight — when Kip's 50 messages reset — then starts fresh. At most the last 30
// turns; "New chat" clears it, and so does signing out.
import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'heykip.kipchat.';
export const KEEP_TURNS = 30;

type Stored<T> = { day: string; turns: T[] };
type TurnLike = { id: number; state: string; restored?: boolean };

/** The phone's calendar day, "2026-11-29". */
export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * What comes back from what was kept: only today's, only finished turns (one still "thinking" when the chat closed
 * never got its answer), the last 30, each marked restored.
 */
export function restore<T extends TurnLike>(raw: unknown, now: Date): T[] {
  const s = raw as Stored<T> | null;
  if (!s || typeof s !== 'object' || s.day !== dayOf(now) || !Array.isArray(s.turns)) return [];
  return s.turns
    .filter((x) => x && typeof x.id === 'number' && x.state !== 'thinking')
    .slice(-KEEP_TURNS)
    .map((x) => ({ ...x, restored: true }));
}

/** What is kept: today's finished turns, the last 30. */
export function keep<T extends TurnLike>(turns: T[], now: Date): Stored<T> {
  return { day: dayOf(now), turns: turns.filter((x) => x.state !== 'thinking').slice(-KEEP_TURNS) };
}

export async function loadChat<T extends TurnLike>(uid: string, now = new Date()): Promise<T[]> {
  try {
    const v = await AsyncStorage.getItem(PREFIX + uid);
    return v ? restore<T>(JSON.parse(v), now) : [];
  } catch {
    return [];
  }
}

export function saveChat<T extends TurnLike>(uid: string, turns: T[], now = new Date()) {
  const k = keep(turns, now);
  (k.turns.length ? AsyncStorage.setItem(PREFIX + uid, JSON.stringify(k)) : AsyncStorage.removeItem(PREFIX + uid)).catch(() => {});
}

export function clearChat(uid: string) {
  AsyncStorage.removeItem(PREFIX + uid).catch(() => {});
}

/** Signing out: no one's chat stays on the phone. */
export async function clearAllChats() {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
    if (keys.length) await AsyncStorage.multiRemove(keys);
  } catch {
    // best effort
  }
}
