// Reads one bank transfer slip (a screenshot from any Thai bank app) and returns its numbers.
// The image is only passed to the model and never stored. The app shows everything for the person to check before saving.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { addUsage } from './usage.ts';

const OUT = ['food', 'transport', 'shopping', 'fun', 'health_beauty', 'home_bills', 'travel', 'family_pets', 'giving', 'learning', 'installments', 'other'];
const IN = ['pay', 'side_gigs', 'gifts', 'other'];
const MODEL = 'claude-haiku-5-5';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
// The person's own categories ("Create your own"), sent by the app. Only `c_` keys with a name are used, at most 8.
type Own = { key: string; name: string; need: boolean };
function ownCats(...lists: unknown[]): Own[] {
  const seen = new Map<string, Own>();
  for (const list of lists)
    for (const c of Array.isArray(list) ? list : []) {
      const k = (c as { key?: unknown })?.key;
      const n = (c as { name?: unknown })?.name;
      if (typeof k === 'string' && /^c_[a-z0-9]{2,12}$/.test(k) && typeof n === 'string' && n.trim() && !seen.has(k))
        seen.set(k, { key: k, name: n.trim().slice(0, 24), need: !!(c as { need?: unknown }).need });
    }
  return [...seen.values()].slice(0, 8);
}
const ownLine = (own: Own[]) =>
  own.length
    ? `The person's own categories (they made these; use the key when what they said or paid for fits one, and prefer it over a built-in category that fits less well — e.g. an album for an own "K-pop"): ${own.map((o) => `${o.key} = ${JSON.stringify(o.name)} (${o.need ? 'a need' : 'a want'})`).join('; ')}.`
    : '';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const tool = {
  name: 'slip',
  description: 'What the slip says. If the image is not a money transfer / payment slip or receipt, set is_slip=false and leave the rest empty.',
  input_schema: {
    type: 'object',
    properties: {
      is_slip: { type: 'boolean' },
      money: {
        type: 'string',
        enum: ['out', 'in'],
        description:
          'out = the phone owner paid/transferred money; in = the phone owner received it. Default to "out": a slip saved from a banking app after a transfer or payment (โอนเงินสำเร็จ, ชำระเงินสำเร็จ, Transfer successful, a QR payment) is always out, whoever it names. Use "in" only when the slip clearly says money came in (รับเงิน, เงินเข้า, ได้รับเงิน, Received, an incoming-transfer notice) or the receiver is the phone owner’s own name.',
      },
      amount: { type: 'number', description: 'the transferred amount in baht (not the fee, not the balance)' },
      name: { type: 'string', description: 'for out: who was paid (shop or person name exactly as on the slip, e.g. "ร้านข้าวมันไก่ป้าแดง", "Shopee"); for in: who sent it' },
      when: {
        type: 'string',
        description: 'date and time on the slip as YYYY-MM-DDTHH:mm in Thai local time, Gregorian year. Thai slips often use Buddhist years: 2569 or 69 means 2026 (subtract 543).',
      },
      ref: { type: 'string', description: 'the transaction reference / เลขที่รายการ / รหัสอ้างอิง exactly as printed; empty if none' },
      bank: { type: 'string', description: 'the bank or wallet app name if visible, e.g. "K PLUS", "SCB", "TrueMoney"' },
      category: {
        type: 'string',
        enum: [...new Set([...OUT, ...IN])],
        description: `money=out: one of ${OUT.join(', ')} (guess from the payee: restaurants/cafés/7-Eleven food → food, Grab/Bolt/BTS/fuel → transport, Shopee/Lazada/clothes → shopping, cinema/games/bars → fun, pharmacy/salon → health_beauty, home_bills ONLY for rent and utility, phone or internet bills (MEA/PEA การไฟฟ้า, MWA/PWA การประปา, AIS, True, dtac, 3BB, NT); home-goods, hardware and furniture stores (HomePro, Thai Watsadu, Global House, IKEA, Index Living Mall, SB Design Square) and household supplies → other, a person’s name with no clue → other). money=in: pay, side_gigs, gifts or other.`,
      },
    },
    required: ['is_slip'],
  },
};

// "Show Kip your subscriptions" (approved mockup): a screenshot of the phone's subscriptions list (iPhone Settings →
// your name → Subscriptions, or Google Play → Payments & subscriptions). Same reader, a different question.
const subsTool = {
  name: 'subs',
  description: 'The active subscriptions on this screenshot. If it is not a subscriptions list, set is_list=false and leave items empty.',
  input_schema: {
    type: 'object',
    properties: {
      is_list: { type: 'boolean' },
      items: {
        type: 'array',
        description: 'Active subscriptions only — skip the Expired / Inactive section.',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'the app or service name as shown, e.g. "YouTube Premium", "iCloud+"' },
            amount: { type: 'number', description: 'the price in baht for one billing period (e.g. 179 for ฿179.00/month). Never guess a price you cannot see.' },
            period: { type: 'string', enum: ['month', 'year', 'week'] },
            renews: { type: 'string', description: 'next renewal date as YYYY-MM-DD (Gregorian; Thai years minus 543), or empty if not shown' },
          },
          required: ['name', 'amount', 'period'],
        },
      },
    },
    required: ['is_list'],
  },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: u } = await sb.auth.getUser();
    if (!u?.user) return json({ error: 'not signed in' }, 401);
    // Plus (a trial that has ended is Free), the person's Allow (PDPA, App Store 5.1.2(i)), and today's cap — all
    // decided by the database (slip_allow), which also counts this call. The app can't set any of these itself.
    const gate = await sb.rpc('slip_allow'); // slips have their own 100 a day, apart from Kip's chat
    if (gate.error) return json({ error: 'busy' }, 503);
    if (gate.data === 'plus') return json({ error: 'plus' }, 402);
    if (gate.data === 'consent') return json({ error: 'consent' }, 403);
    if (gate.data === 'limit') return json({ error: 'limit' }, 429);
    const { data: p } = await sb.from('profiles').select('display_name').eq('id', u.user.id).single();
    const key = Deno.env.get('ANTHROPIC_API_KEY');
    if (!key) return json({ error: 'no key' }, 503);

    const { image, mediaType, today, kind, own: ownRaw } = await req.json();
    const own = ownCats(ownRaw);
    const slipTool = own.length ? JSON.parse(JSON.stringify(tool)) : tool;
    if (own.length) slipTool.input_schema.properties.category.enum.push(...own.map((o) => o.key));
    const subs = kind === 'subs';
    if (typeof image !== 'string' || image.length < 100) return json({ error: 'no image' }, 400);
    if (image.length > 7_000_000) return json({ error: 'too big' }, 413);
    const type = ['image/jpeg', 'image/png', 'image/webp'].includes(mediaType) ? mediaType : 'image/jpeg';

    // Only a real name helps (a sign-in email or its first part, e.g. "pim.k@…" → "pim.k", says nothing on a slip).
    const name = String(p?.display_name ?? '').trim();
    const owner = name && !/[@+.\d]/.test(name) ? `The phone owner is called "${name}" — if the slip shows money going TO this name, it is money in.` : '';
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        model: MODEL,
        max_tokens: subs ? 900 : 400,
        system: subs
          ? `You read phone subscription lists (App Store / Google Play) exactly. Never guess a name, price or date you cannot see. Today is ${String(today ?? '').slice(0, 10)} in Thailand.`
          : `You read Thai bank transfer slips and payment receipts exactly. Never guess numbers you cannot see. Today is ${String(today ?? '').slice(0, 10)} in Thailand. ${owner} ${ownLine(own)}`,
        tools: [subs ? subsTool : slipTool],
        tool_choice: { type: 'tool', name: subs ? 'subs' : 'slip' },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: type, data: image } },
              { type: 'text', text: subs ? 'Read the subscriptions on this screenshot.' : 'Read this slip.' },
            ],
          },
        ],
      }),
    });
    if (!r.ok) return json({ error: 'busy', detail: (await r.text()).slice(0, 300) }, 502);
    const out = await r.json();
    addUsage(u.user.id, 'read-slip', out.usage);
    const use = (out.content ?? []).find((c: { type: string }) => c.type === 'tool_use');
    if (!use) return json({ error: 'no reply' }, 502);
    return json(use.input);
  } catch (e) {
    return json({ error: String(e).slice(0, 200) }, 500);
  }
});
