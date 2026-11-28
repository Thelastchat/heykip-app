// What each AI call cost, added to the person's day in ai_usage (29 Nov plan: measure before setting caps).
// Only token counts and spoken characters — never what was said. Written with the service role, after the reply is
// sent, so nobody waits for it. (The same file sits in kip, kip-do and read-slip.)
import { createClient } from 'jsr:@supabase/supabase-js@2';

type Usage = { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };

export function addUsage(user: string, fn: 'kip' | 'kip-do' | 'read-slip' | 'voice', usage?: Usage | null, voiceChars = 0) {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key || (!usage && !voiceChars)) return;
  const n = (v?: number) => Math.max(0, Math.round(Number(v) || 0));
  const done = createClient(url, key)
    .rpc('add_ai_usage', {
      p_user: user,
      p_fn: fn,
      p_input: n(usage?.input_tokens),
      p_output: n(usage?.output_tokens),
      p_cache_read: n(usage?.cache_read_input_tokens),
      p_cache_write: n(usage?.cache_creation_input_tokens),
      p_voice_chars: n(voiceChars),
    })
    .then(({ error }) => {
      if (error) console.error('usage', fn, error.message);
    });
  (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime?.waitUntil?.(done);
}
