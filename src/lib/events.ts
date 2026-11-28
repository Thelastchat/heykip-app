// Usage counts (29 Nov plan, section 4): how HeyKip is used, as daily counts only — like "logged 3 times today".
// Never what anyone wrote, said, spent or photographed: an event name and, at most, a short tag ("slip", "yearly").
// Counted in HeyKip's own database (count_event), kept 90 days, off in Privacy & data. Fire and forget: a count
// never slows the app or shows an error.
import { supabase } from '@/lib/supabase';

export type AppEvent =
  | 'app_open'
  | 'setup_done'
  | 'log_saved'
  | 'kip_message'
  | 'kip_do_tapped'
  | 'kip_change_dismissed'
  | 'slip_read'
  | 'slip_category_changed'
  | 'voice_reply'
  | 'cap_hit'
  | 'over_budget_seen'
  | 'goal_created'
  | 'promise_made'
  | 'promise_kept'
  | 'paywall_view'
  | 'plus_bought'
  | 'error_shown';

/** A short tag the database accepts (lower case letters, digits, - and _, up to 24); anything else is dropped. */
export const tagOf = (s?: string | null) => (s && /^[a-z0-9_-]{1,24}$/.test(s) ? s : '');

export function count(event: AppEvent, tag?: string | null) {
  supabase.rpc('count_event', { p_event: event, p_detail: tagOf(tag) }).then(
    () => {},
    () => {},
  );
}

const once = new Map<string, string>();
const dayKey = () => new Date().toDateString();
/** At most once a day per app run (opening the app, seeing the over-budget state). */
export function countToday(event: AppEvent, tag?: string | null) {
  const k = `${event}:${tag ?? ''}`;
  if (once.get(k) === dayKey()) return;
  once.set(k, dayKey());
  count(event, tag);
}
