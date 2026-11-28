// Which language someone wrote in. The same as Kip's on the server (supabase/functions/kip/brain.ts — the logic
// tests check the two agree), so an answer the app writes itself comes back in the language they asked in.

/** English words that hold a sentence together — a Thai sentence with "Netflix" or "iPhone" in it has none of them. */
const EN_GLUE = /\b(i|i'm|im|my|me|how|what|when|where|why|which|did|do|does|can|could|should|will|much|many|on|in|for|the|a|an|to|is|are|was|were|it|this|that|last|left|spend|spent|paid|pay|buy|bought|afford|today|month|week|and|or|have|has|more|less|save)\b/gi;

/**
 * The language a message is in (28 Nov: "any Thai letter → Thai" answered "How much did I spend on ข้าวมันไก่" in
 * Thai). No Thai: English (or the app's language for just numbers). With Thai: English only when the sentence itself
 * is English — at least two English glue words and at least as many English letters as Thai ones (vowel and tone
 * marks not counted) — so "ซื้อ iPhone 17 Pro ไหวไหม" and "Kip ช่วยดู Netflix หน่อย" stay Thai.
 */
export function saidIn(said: string, appLang?: string): 'Thai' | 'English' {
  const thai = (said.match(/[\u0E01-\u0E30\u0E32\u0E33\u0E40-\u0E46]/g) ?? []).length;
  const rest = said.replace(/\b(hey\s?)?kip\b/gi, '');
  const latin = (rest.match(/[a-z]/gi) ?? []).length;
  if (!thai) return latin >= 2 ? 'English' : appLang === 'th' ? 'Thai' : 'English';
  const glue = (rest.match(EN_GLUE) ?? []).length;
  return glue >= 2 && latin >= thai ? 'English' : 'Thai';
}
