// 100 different people (29 Nov): students on ฿3,000 to managers on ฿120,000, rent or living at home, every kind of
// payday, every goal type, Free and Plus, Thai and English, light and dark, bigger text, a small phone. Each one opens
// the main screens and presses the main buttons. Checked for each: nothing broken, no crash, nothing wider than the
// phone, the plan never spends more than the pay, Home's "Left this month" is the plan minus what was spent, and a bill
// that changes every month asks what it came to. Money text that gets cut off ("฿12,3…") is collected as a warning.
// Run on its own (it takes a while): node tests/e2e/run.cjs people   (PEOPLE=20 for fewer)
const fs = require('fs');
const path = require('path');
const { check, scenario, open, go, sane, screenText, tap, visible, OUT } = require('./kit.cjs');
const { person } = require('./seed.cjs');
const X = require(process.env.EXPECT || '/tmp/heykip-expect.cjs');

const fmt = (n) => '฿' + Math.round(n).toLocaleString('en-US');
// The same people every run (a seeded shuffle), so a failure can be run again.
let seed = 20261129;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];

const INCOMES = [3000, 4500, 6000, 7500, 9000, 11000, 13000, 15000, 18000, 22000, 25000, 30000, 38000, 50000, 75000, 120000];
const PAYDAYS = [1, 5, 10, 15, 20, 25, 26, 28, 30, 31];
const CATS = ['food', 'food', 'food', 'transport', 'transport', 'shopping', 'fun', 'health_beauty', 'travel', 'giving'];
const NOTES = { food: ['ข้าวมันไก่', 'Lunch', 'GrabFood', '7-Eleven', 'ชานมไข่มุก'], transport: ['BTS', 'Grab', 'น้ำมัน'], shopping: ['Shopee', 'Uniqlo', 'Lazada'], fun: ['Movie', 'Concert', 'Game'], health_beauty: ['Watsons', 'Haircut'], travel: ['Hotel'], giving: ['Wedding'] };

function goalFor(kind, income) {
  const big = income * 6;
  switch (kind) {
    case 'trip': return { title: pick(['Japan trip', 'เที่ยวเกาหลี', 'Bali']), kind: 'trip', target: Math.round(big / 1000) * 1000 || 20000, saved: Math.round(rnd() * 5) * 1000, due: '2027-' + pick(['04', '08', '12']) + '-25' };
    case 'gadget': return { title: pick(['New phone', 'iPad', 'กล้อง']), kind: 'gadget', target: pick([15000, 30000, 45000]), saved: 0, due: '2027-06-25' };
    case 'monthly': return { title: pick(['Mum', 'ให้แม่', 'Savings']), kind: 'monthly', monthly: pick([500, 1000, 2000, 5000]) };
    case 'safety': return { title: 'Safety net', kind: 'safety_net', target: income * 3, saved: 0, due: null };
    case 'reached': return { title: 'Concert ticket', kind: 'gadget', target: 5000, saved: 5000, due: '2027-02-25' };
    default: return { title: 'Home', kind: 'home', target: 500000, saved: 20000, due: '2030-12-25' };
  }
}

function makePerson(i) {
  const income = pick(INCOMES);
  const atHome = rnd() < 0.35;
  const rent = atHome ? 0 : Math.min(18000, Math.round((income * (0.15 + rnd() * 0.2)) / 500) * 500);
  const payday = pick(PAYDAYS);
  const goalKind = pick(['trip', 'trip', 'gadget', 'monthly', 'safety', 'reached', 'home']);
  const plan = rnd() < 0.5 ? 'trial' : 'free';
  // Spending inside this pay cycle only (days ago, never before the cycle started).
  const P = X.period(payday, new Date());
  const daysIn = Math.max(0, Math.floor((Date.now() - P.start.getTime()) / 86400000));
  const heavy = rnd() < 0.15; // someone who spends far more than planned
  const n = Math.floor(rnd() * 14);
  const spends = Array.from({ length: n }, () => {
    const cat = pick(CATS);
    const amount = Math.round((heavy ? 300 + rnd() * 3000 : 40 + rnd() * (income / 60)) / 5) * 5;
    return [cat, amount, Math.floor(rnd() * (daysIn + 1)), pick(NOTES[cat])];
  });
  const { db } = person({ income, rent, payday, plan, goal: goalFor(goalKind, income), spends });
  // Bills people really have: electricity (changes each month), a phone plan with a due day, maybe Netflix.
  let m = db.profiles[0].budget;
  const bills = [];
  if (rnd() < 0.7) bills.push(['ค่าไฟ', Math.round((250 + rnd() * 900) / 10) * 10, { type: 'utilities' }]);
  if (rnd() < 0.6) bills.push([pick(['ค่าโทรศัพท์', 'AIS', 'True']), pick([299, 399, 499, 699]), { type: 'phone', day: pick([5, 15, 20, 28]), remind: 'before' }]);
  if (rnd() < 0.4) bills.push(['Netflix', pick([99, 169, 349, 419]), { type: 'streaming', day: pick([3, 12, 22]) }]);
  // Bills are added the way the app adds them (1 Dec): after fun money and the goal, living money bends too.
  for (const [name, amount, extra] of bills) m = X.addBill(m, name, amount, extra, { living: true }).month;
  db.profiles[0].budget = m;
  const who = `#${i + 1} ${fmt(income)} pay${rent ? `, rent ${fmt(rent)}` : ', at home'}, payday ${payday}, ${goalKind}, ${plan === 'trial' ? 'Plus' : 'Free'}${heavy ? ', spends a lot' : ''}`;
  const look = rnd() < 0.3 ? 'dark' : 'light';
  const lang = rnd() < 0.35 ? 'th' : 'en';
  const textStep = rnd() < 0.2 ? pick([1, 2]) : 0;
  const width = rnd() < 0.15 ? 320 : 390;
  return { who, db, income, rent, bills, opts: { look, lang, textStep, width }, heavy };
}

const ROUTES = ['/month', '/goals', '/history', '/subscriptions', '/add', '/talk', '/profile', '/calendar'];

/** Text a person can't fully read: cut with "…" (money is the worst case), and anything wider than the phone. */
async function cutOff(page) {
  return page.evaluate(() => {
    const W = innerWidth;
    const cut = [];
    const wide = [];
    for (const e of document.querySelectorAll('div,span')) {
      const own = [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
      if (!own) continue;
      const s = getComputedStyle(e);
      const b = e.getBoundingClientRect();
      if (!b.width || s.visibility === 'hidden' || b.bottom < 0 || b.top > innerHeight * 4) continue;
      const clamped = (s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none') && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2);
      if (clamped) cut.push(e.textContent.trim().slice(0, 50));
      if (b.right > W + 2 && !e.closest('[style*="overflow-x"], [data-testid=row]') && !e.closest('div[class*="r-150rngu"]')) wide.push(e.textContent.trim().slice(0, 40));
    }
    return { cut: [...new Set(cut)].slice(0, 6), wide: [...new Set(wide)].slice(0, 4) };
  });
}

const { PNG } = require('pngjs');
/** What a person can't see even though it's on the page, judged from the real pixels of a screenshot:
 *  - faint: text whose colour is too close to the colour actually behind it (under 3:1, the floor for large text) —
 *    e.g. white text on a light card in dark mode;
 *  - hidden: the last lines of a screen still under something pinned to the bottom (the chat box, a button, the tab
 *    bar) after scrolling all the way down. */
async function unseeable(page) {
  await page.mouse.move(195, 420);
  for (let k = 0; k < 25; k++) await page.mouse.wheel(0, 800);
  await page.waitForTimeout(900);
  const items = await page.evaluate(() => {
    const out = [];
    for (const e of document.querySelectorAll('div,span')) {
      if (![...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim().length > 1)) continue;
      const s = getComputedStyle(e);
      const b = e.getBoundingClientRect();
      if (b.width < 4 || b.height < 4 || b.bottom < 0 || b.top > innerHeight - 1 || s.visibility === 'hidden') continue;
      let op = 1;
      for (let n = e; n; n = n.parentElement) op *= Number(getComputedStyle(n).opacity);
      if (op < 0.3) continue; // faded on purpose
      const top = document.elementFromPoint(b.left + Math.min(20, b.width / 2), b.top + b.height / 2);
      let pinned = false;
      const covered = !!top && !e.contains(top) && !top.contains(e); // under a sheet, a row's swipe actions…
      if (covered)
        for (let n = top; n; n = n.parentElement) {
          const ps = getComputedStyle(n).position;
          const r = n.getBoundingClientRect();
          // a bar pinned to the bottom (not a full-screen layer, which covers everything on purpose)
          if ((ps === 'fixed' || ps === 'absolute') && r.bottom >= innerHeight - 2 && r.width > innerWidth * 0.6 && r.height < innerHeight * 0.4 && getComputedStyle(n).pointerEvents !== 'none') {
            pinned = true;
            break;
          }
        }
      out.push({ text: e.textContent.trim().slice(0, 32), color: (s.color.match(/[\d.]+/g) || []).map(Number), box: [b.left, b.top, b.width, b.height], pinned, covered, dpr: devicePixelRatio });
    }
    return out;
  });
  const png = PNG.sync.read(await page.screenshot());
  const lum = ([r, g, b]) => [r, g, b].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const faint = [];
  const hidden = [];
  for (const it of items) {
    if (it.pinned) {
      hidden.push(it.text);
      continue;
    }
    if (it.covered) continue; // under an open sheet or behind a row on purpose: its pixels aren't its own
    const d = it.dpr;
    const counts = new Map();
    const [x0, y0, w, h] = it.box.map((v) => Math.round(v * d));
    for (let y = Math.max(0, y0); y < Math.min(png.height, y0 + h); y += 2)
      for (let x = Math.max(0, x0); x < Math.min(png.width, x0 + w); x += 2) {
        const k = (y * png.width + x) * 4;
        const key = (png.data[k] >> 3) + ',' + (png.data[k + 1] >> 3) + ',' + (png.data[k + 2] >> 3);
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    if (!counts.size) continue;
    const bg = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0].split(',').map((v) => Number(v) * 8 + 4);
    const a = it.color[3] ?? 1; // a see-through text colour blends with what's behind it
    const fg = it.color.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a));
    const [L1, L2] = [lum(fg), lum(bg)].sort((p, q) => q - p);
    const ratio = (L1 + 0.05) / (L2 + 0.05);
    if (ratio < 3) faint.push(`${it.text} (${ratio.toFixed(1)}:1)`);
  }
  return { faint: [...new Set(faint)].slice(0, 5), hidden: [...new Set(hidden)].slice(0, 5) };
}

module.exports = async function peopleTests(browser) {
  const N = Number(process.env.PEOPLE) || 100;
  // START=40 runs people 41… (the same people as a full run: the ones before are made, not run).
  const START = Number(process.env.START) || 0;
  const warnings = [];
  const shots = path.join(OUT, 'people');
  fs.mkdirSync(shots, { recursive: true });
  for (let i = 0; i < START + N; i++) {
    const p = makePerson(i);
    if (i < START) continue;
    scenario('Person ' + p.who + ` · ${p.opts.lang}/${p.opts.look}${p.opts.textStep ? ` text+${p.opts.textStep}` : ''}${p.opts.width === 320 ? ' small phone' : ''}`);
    let page;
    try {
      const m = p.db.profiles[0].budget;
      const total = X.spendingTotal(m) + X.billsTotal(m) + X.savingTotal(m);
      await check(null, `Plan: never more than the pay (${fmt(total)} of ${fmt(p.income)})`, total <= p.income, () => ({ total, income: p.income, spend: m.spend, bills: m.bills }));

      page = await open(browser, { db: p.db, ...p.opts });
      let home = await sane(page, 'Home');
      const c0 = await cutOff(page);
      await check(page, 'Home: nothing wider than the phone', !c0.wide.length, () => c0.wide);
      if (c0.cut.some((t) => /฿|\d/.test(t))) warnings.push({ who: p.who, where: 'Home', cut: c0.cut.filter((t) => /฿|\d/.test(t)) });
      await page.screenshot({ path: path.join(shots, `${String(i + 1).padStart(3, '0')}-home.png`), fullPage: true }).catch(() => {});
      const uh = await unseeable(page);
      await check(page, 'Home: every word readable against what’s behind it', !uh.faint.length, () => uh.faint);
      await check(page, 'Home: nothing hidden under the tab bar at the bottom', !uh.hidden.length, () => uh.hidden);

      // Left this month = the plan's spending money − what was spent this cycle (English only: Thai formats the same
      // number, so the check is the same; it reads the number either way).
      const spent = p.db.transactions.filter((t) => t.kind === 'spend' && t.category_id !== 'spend-home_bills' && new Date(t.occurred_at) >= X.period(m.payday, new Date()).start).reduce((a, t) => a + Number(t.amount), 0);
      const left = X.spendingTotal(m) - spent;
      const want = left >= 0 ? fmt(left) : fmt(-left);
      for (let k = 0; k < 15 && !home.includes(want); k++) {
        await page.waitForTimeout(200);
        home = await screenText(page);
      }
      await check(page, `Home: Left this month is ${left >= 0 ? '' : 'over by '}${want}`, home.includes(want), () => home.slice(0, 300));

      for (const r of ROUTES) {
        await go(page, r, 1700);
        await sane(page, r);
        const c = await cutOff(page);
        if (c.wide.length) await check(page, `${r}: nothing wider than the phone`, false, () => c.wide);
        if (c.cut.some((t) => /฿|\d/.test(t))) warnings.push({ who: p.who, where: r, cut: c.cut.filter((t) => /฿|\d/.test(t)) });
        const u = await unseeable(page);
        await check(page, `${r}: every word readable against what's behind it`, !u.faint.length, () => u.faint);
        await check(page, `${r}: nothing hidden under the chat box or buttons at the bottom`, !u.hidden.length, () => u.hidden);
        if (r === '/month') {
          await page.screenshot({ path: path.join(shots, `${String(i + 1).padStart(3, '0')}-month.png`), fullPage: true }).catch(() => {});
          const text = await screenText(page);
          const over = X.spendingTotal(m) + X.billsTotal(m) + X.savingTotal(m) - p.income;
          if (over > 0) await check(page, 'Plan screen: says it’s more than the pay', /more than your pay|เกินเงินเดือน/.test(text), () => text.slice(0, 300));
        }
      }

      // A bill that changes every month: slide it, say what it came to, see Home move by the difference.
      const elec = p.bills.find((b) => b[0] === 'ค่าไฟ');
      if (elec && p.opts.lang === 'en') {
        await go(page, '/', 2500);
        // Home shows only the next bill (1 Dec): the electricity bill may be in See all bills.
        if (!(await page.getByRole('button', { name: new RegExp('^ค่าไฟ ') }).count())) await tap(page, visible(page.getByRole('button', { name: 'See all bills' })), { wait: 1000 }).catch(() => {});
        const card = visible(page.getByRole('button', { name: new RegExp('^ค่าไฟ ') }));
        await card.scrollIntoViewIfNeeded().catch(() => {});
        // Open its card (the first unpaid one is open already; tapping a closed one opens it).
        const open1 = await page.getByRole('slider', { name: 'Slide to mark paid' }).count();
        if (!open1) await card.click().catch(() => {});
        const before = await screenText(page);
        if (/about ฿/.test(before)) {
          await tap(page, card, { wait: 600 }).catch(() => {});
          const slider = visible(page.getByRole('slider', { name: 'Slide to mark paid' }));
          if (await slider.count()) {
            const box = await slider.boundingBox();
            if (box) {
              const y = box.y + box.height / 2;
              await page.mouse.move(box.x + 30, y);
              await page.mouse.down();
              for (let k = 1; k <= 30; k++) {
                await page.mouse.move(box.x + 30 + (300 * k) / 30, y);
                await page.waitForTimeout(16);
              }
              await page.mouse.up();
              await page.waitForTimeout(1500);
            }
            const asked = await screenText(page);
            const askedRight = /How much was .* this month\?/.test(asked);
            await check(page, 'Changing bill: sliding asks what it came to', askedRight, () => asked.slice(-400));
            if (askedRight) {
              const real = elec[1] + pick([-60, 0, 80, 230]);
              await visible(page.getByRole('textbox')).fill(String(real));
              await tap(page, visible(page.getByRole('button', { name: 'Mark paid' })), { wait: 1500 });
              const log = p.db.profiles[0].budget.paidLog ?? [];
              const e = log.find((x) => x.name === 'ค่าไฟ');
              await check(page, `Changing bill: saved as paid at ${fmt(real)}`, !!e && (real === elec[1] ? e.actual === undefined : e.actual === real), () => log);
            }
          }
        }
      }
    } catch (e) {
      await check(page ?? null, 'Person runs to the end', false, () => String(e.message).split('\n')[0]);
    } finally {
      await page?.close().catch(() => {});
    }
  }
  fs.writeFileSync(path.join(OUT, `people-warnings-${START}.json`), JSON.stringify(warnings, null, 1));
  console.log(`\n${warnings.length} places where money text is cut off (see out/people-warnings.json).`);
};
