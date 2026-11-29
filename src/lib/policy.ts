// The privacy policy, in plain words — one copy, read by the app's Privacy policy screen and by
// scripts/privacy-page.ts, which writes the public web page from it. Only states what is true of the app
// today: update POLICY_UPDATED (src/lib/privacy.ts) and these lines whenever what we collect or who
// processes it changes, then run `npm run privacy-page` and publish the page again.
import { t } from '@/lib/i18n';
import { PRIVACY_EMAIL } from '@/lib/privacy';

export type PolicySection = { title: string; lines: string[] };

/** The policy in the current language. Call it inside a component or inLang(), never at the top level. */
export function policySections(): PolicySection[] {
  return [
    {
      title: t('What we keep'),
      lines: [
        t('Your email, and the name and photo you add.'),
        t('Your goal photos, and the promise you sign at setup.'),
        t('Your plan: pay, payday, rent, bills, budgets and goals.'),
        t('What you log: amount, category, note, time — and for slips, who you paid and the slip’s reference number.'),
        t('When you agreed to let Kip read for you.'),
      ],
    },
    {
      title: t('What we never keep'),
      lines: [
        t('Slip pictures — they stay in your Photos.'),
        t('Voice recordings — what you say becomes text, and the sound isn’t saved.'),
        t('Photos you didn’t add to HeyKip, your contacts, location or bank logins.'),
        t('Anything to sell. We don’t sell or share your data for ads.'),
      ],
    },
    {
      title: t('Why'),
      lines: [t('To run your money plan and show your money — that’s the app you signed up for.'), t('Kip’s AI reading (Talk to Kip, slips) only with your Allow, and you can turn it off any time.')],
    },
    {
      title: t('Who helps us'),
      lines: [
        t('Supabase stores your account and data (servers in Singapore).'),
        t(
          'Anthropic’s AI reads what you type or say to Kip and the slips you send, only when you allow it (servers in the USA). It deletes it within 30 days — longer only if its safety checks flag misuse — and doesn’t use it to train AI.',
        ),
        t('Apple turns your voice into words when you tap the mic (Apple’s speech recognition).'),
        t('Google turns Kip’s replies into his voice when you talk to him out loud — only Kip’s words go, nothing else about you (servers outside Thailand).'),
        t('RevenueCat checks your Plus subscription with Apple. It gets your account number and what you bought, never your money or spending.'),
        t('So your data does leave Thailand — each of them is bound to protect it.'),
      ],
    },
    {
      title: t('How long'),
      lines: [t('Until you delete it. Delete one entry, all spending, or your whole account any time in Profile → Privacy & data.')],
    },
    {
      title: t('Your rights'),
      lines: [
        t('Under Thailand’s PDPA you can see, correct, take a copy of, or delete your data, and take back your consent.'),
        t('Ask us first at {email}. If you’re still not happy, you can complain to the Personal Data Protection Committee (PDPC).', { email: PRIVACY_EMAIL }),
      ],
    },
    {
      title: t('Keeping it safe'),
      lines: [
        t('Encrypted connections, and every row is locked to your own account.'),
        t('Your sign-in is kept in your iPhone’s Keychain, and your photos are private to you.'),
        t('If your data is ever leaked, we tell the PDPC within 72 hours, and tell you quickly if it could affect you.'),
      ],
    },
  ];
}
