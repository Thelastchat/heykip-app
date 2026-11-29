// Writes the public privacy policy page (English and Thai) from the same lines the app shows.
// Run: npm run privacy-page  → web/privacy/index.html, then publish that folder (GitHub Pages: /privacy/).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { inLang, monthLong, shownYear, t, type Lang } from '../src/lib/i18n';
import { policySections } from '../src/lib/policy';
import { POLICY_UPDATED, PRIVACY_EMAIL } from '../src/lib/privacy';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// The email inside a line becomes a link.
const linked = (s: string) => esc(s).replace(esc(PRIVACY_EMAIL), `<a href="mailto:${PRIVACY_EMAIL}?subject=HeyKip%20privacy">${PRIVACY_EMAIL}</a>`);

function article(lang: Lang) {
  return inLang(lang, () => {
    const d = POLICY_UPDATED;
    const sections = policySections()
      .map((s) => `      <section>\n        <h2>${esc(s.title)}</h2>\n        <ul>\n${s.lines.map((l) => `          <li>${linked(l)}</li>`).join('\n')}\n        </ul>\n      </section>`)
      .join('\n');
    return `    <article lang="${lang}" id="${lang}">
      <h1>${esc(t('Privacy policy'))}</h1>
      <p class="updated">${esc(t('HeyKip · updated {date}', { date: `${d.getDate()} ${monthLong(d.getMonth())} ${shownYear(d)}` }))}</p>
${sections}
    </article>`;
  });
}

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>HeyKip Privacy Policy</title>
  <meta name="description" content="What HeyKip keeps, what it never keeps, and who helps run it.">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500&family=IBM+Plex+Sans+Thai:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root { --bg: #ffffff; --ink: #111111; --muted: #6e6e68; --line: rgba(17,17,17,.08); --soft: #f6f5f1; }
    @media (prefers-color-scheme: dark) { :root { --bg: #121214; --ink: #f3f2ec; --muted: #a6a59e; --line: rgba(243,242,236,.1); --soft: #1b1b1e; } }
    * { box-sizing: border-box; }
    html { -webkit-text-size-adjust: 100%; }
    body { margin: 0; background: var(--bg); color: var(--ink); font: 400 16px/1.6 Geist, "IBM Plex Sans Thai", system-ui, sans-serif; }
    [lang="th"] { font-family: "IBM Plex Sans Thai", Geist, system-ui, sans-serif; line-height: 1.75; }
    main { max-width: 640px; margin: 0 auto; padding: 32px 16px 64px; }
    header { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 40px; }
    .brand { font-weight: 500; font-size: 17px; letter-spacing: -0.2px; }
    nav { display: flex; gap: 4px; padding: 4px; border-radius: 999px; background: var(--soft); }
    nav a { padding: 4px 12px; border-radius: 999px; color: var(--muted); text-decoration: none; font-size: 14px; }
    nav a[aria-current="true"] { background: var(--bg); color: var(--ink); }
    h1 { font-weight: 500; font-size: 32px; line-height: 1.25; letter-spacing: -0.6px; margin: 0 0 8px; }
    [lang="th"] h1 { letter-spacing: 0; }
    .updated { color: var(--muted); font-size: 14px; margin: 0 0 32px; }
    section { padding: 24px 0; border-top: 1px solid var(--line); }
    h2 { font-weight: 500; font-size: 18px; margin: 0 0 12px; }
    ul { margin: 0; padding-left: 20px; }
    li { margin: 0 0 8px; }
    li::marker { color: var(--muted); }
    a { color: inherit; text-underline-offset: 3px; }
    a:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; border-radius: 4px; }
    article + article { margin-top: 64px; }
    .js article[hidden] { display: none; }
    footer { margin-top: 48px; color: var(--muted); font-size: 14px; }
  </style>
</head>
<body>
  <main>
    <header>
      <span class="brand">HeyKip</span>
      <nav aria-label="Language"><a href="#en" data-lang="en">English</a><a href="#th" data-lang="th">ไทย</a></nav>
    </header>
${article('en')}
${article('th')}
    <footer><a href="mailto:${PRIVACY_EMAIL}?subject=HeyKip%20privacy">${PRIVACY_EMAIL}</a></footer>
  </main>
  <script>
    // Without JavaScript both languages show, one after the other. With it, one at a time:
    // #th or ?lang=th, else the browser's language.
    (function () {
      document.documentElement.classList.add('js');
      var q = new URLSearchParams(location.search).get('lang');
      var h = location.hash.slice(1);
      var pick = h === 'th' || h === 'en' ? h : q === 'th' || q === 'en' ? q : (navigator.language || '').toLowerCase().indexOf('th') === 0 ? 'th' : 'en';
      function show(lang) {
        document.querySelectorAll('article').forEach(function (a) { a.hidden = a.lang !== lang; });
        document.querySelectorAll('nav a').forEach(function (a) { a.setAttribute('aria-current', a.dataset.lang === lang ? 'true' : 'false'); });
        document.documentElement.lang = lang;
      }
      document.querySelectorAll('nav a').forEach(function (a) {
        a.addEventListener('click', function (e) { e.preventDefault(); history.replaceState(null, '', '#' + a.dataset.lang); show(a.dataset.lang); window.scrollTo(0, 0); });
      });
      show(pick);
    })();
  </script>
</body>
</html>
`;

const dir = join(process.cwd(), 'web', 'privacy');
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'index.html'), html);
const missing = inLang('th', () => policySections().flatMap((s) => [s.title, ...s.lines]).filter((l) => !/[฀-๿]/.test(l)));
if (missing.length) {
  console.log('✗ Thai missing for:', missing);
  process.exit(1);
}
console.log('✓ wrote web/privacy/index.html');
