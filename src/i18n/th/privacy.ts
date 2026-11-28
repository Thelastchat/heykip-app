// Thai for privacy, consent and saved entries — see src/i18n/GUIDE.md.
const th: Record<string, string> = {
  // Before Kip reads for you
  'Before Kip reads for you': 'ก่อน Kip จะอ่านให้นะ',
  'Turn this off or delete everything any time in **Profile → Privacy & data**.': 'ปิดหรือลบทุกอย่างได้ตลอดที่ **โปรไฟล์ → ความเป็นส่วนตัวและข้อมูล**',
  'To read what you type or say, and your slips, Kip sends them to **Anthropic’s AI** — Anthropic is a company outside Thailand.':
    'เพื่ออ่านสิ่งที่พิมพ์หรือพูด และสลิป Kip จะส่งไปให้ **AI ของ Anthropic** ซึ่งเป็นบริษัทนอกประเทศไทย',
  'We keep **what you log** — amount, name, category, when. Slip pictures stay in your Photos.': 'เราเก็บ**สิ่งที่บันทึก** — ยอดเงิน ชื่อ หมวด เมื่อไหร่ ส่วนรูปสลิปยังอยู่ในแอปรูปภาพในเครื่อง',
  'Anthropic deletes it within 30 days (longer only if it’s flagged for misuse) and **never trains AI on it**. Nothing is sold, ever.':
    'Anthropic ลบทิ้งภายใน 30 วัน (เก็บนานกว่านั้นเฉพาะเมื่อพบการใช้งานผิดกฎ) และ**ไม่เอาไปฝึก AI** เราไม่ขายข้อมูลเด็ดขาด',
  Allow: 'อนุญาต',
  'Not now — you can still type it in yourself': 'ไว้ก่อน — ยังพิมพ์จดเองได้นะ',
  'Privacy policy': 'นโยบายความเป็นส่วนตัว',
  'Kip’s reading is turned off — turn it on in Profile → Privacy & data.': 'ปิดการอ่านของ Kip ไว้อยู่ — เปิดได้ที่ โปรไฟล์ → ความเป็นส่วนตัวและข้อมูล',

  // Privacy & data
  'Privacy & data': 'ความเป็นส่วนตัวและข้อมูล',
  'Kip’s AI, what’s saved, delete': 'AI ของ Kip · ข้อมูลที่จดไว้ · ลบ',
  'Your money stays yours': 'เรื่องเงินเป็นเรื่องส่วนตัว',
  'Only your account can see it. Encrypted on the way. Never sold.': 'มีแค่บัญชีตัวเองที่เห็น ส่งแบบเข้ารหัส และไม่มีวันขาย',
  'Kip’s AI': 'AI ของ Kip',
  'Let Kip read for me': 'ให้ Kip อ่านให้',
  'Making HeyKip better': 'ช่วยให้ HeyKip ดีขึ้น',
  'Count how I use HeyKip': 'นับว่าฉันใช้ HeyKip ยังไง',
  'Daily counts only, like “logged 3 times today”. Never what you write, say or spend. Kept 90 days.': 'นับเป็นตัวเลขรายวันเท่านั้น เช่น “วันนี้บันทึก 3 ครั้ง” ไม่เก็บสิ่งที่พิมพ์ พูด หรือจ่าย เก็บไว้ 90 วัน',
  'Counting is off — what was counted is deleted.': 'ปิดการนับแล้ว — ลบตัวเลขที่นับไว้ทั้งหมดแล้ว',
  'How much you use Kip each day and what his AI costs us: counts only, to keep the daily limits fair.': 'คุณใช้ Kip วันละเท่าไหร่ และค่า AI ที่เราจ่าย: เป็นตัวเลขเท่านั้น เพื่อให้เพดานรายวันยุติธรรม',
  'How you use HeyKip, as daily counts only (like “logged 3 times today”): never what you write, say or spend. Kept 90 days. Turn it off in Privacy & data.': 'คุณใช้ HeyKip ยังไง เป็นตัวเลขรายวันเท่านั้น (เช่น “วันนี้บันทึก 3 ครั้ง”) ไม่เก็บสิ่งที่พิมพ์ พูด หรือจ่าย เก็บไว้ 90 วัน ปิดได้ใน ความเป็นส่วนตัวและข้อมูล',
  'Daily counts show us what helps and what doesn’t, so we can make HeyKip better. Only HeyKip sees them.': 'ตัวเลขรายวันบอกเราว่าอะไรช่วยได้ อะไรไม่ช่วย เพื่อทำ HeyKip ให้ดีขึ้น มีแค่ HeyKip ที่เห็น',
  'Talk to Kip, slips and finding slips. Sent to Anthropic, deleted in 30 days.': 'คุยกับ Kip อ่านสลิป และหาสลิป ส่งไปที่ Anthropic และลบภายใน 30 วัน',
  'Kip’s reading is off — nothing is sent to the AI.': 'ปิดการอ่านของ Kip แล้ว — ไม่มีอะไรส่งไปที่ AI',
  'Your data': 'ข้อมูลของฉัน',
  'Everything Kip saved': 'ทุกอย่างที่ Kip จดไว้',
  'See every entry · swipe to delete one': 'ดูทุกรายการ · ปัดเพื่อลบทีละรายการ',
  'The full version, in plain words': 'ฉบับเต็ม เขียนแบบอ่านง่าย',
  Questions: 'มีคำถาม',
  'Delete all spending & slips': 'ลบรายจ่ายและสลิปทั้งหมด',
  'Keeps your account, goals and plan': 'บัญชี เป้าหมาย และแผนยังอยู่ครบ',
  'Everything, for good': 'ลบทุกอย่างถาวร',
  'Delete all spending & slips?': 'ลบรายจ่ายและสลิปทั้งหมดเลยไหม?',
  'Every entry you saved — typed, from slips or from Kip — is deleted for good. Your account, goals and plan stay. This can’t be undone.':
    'ทุกรายการที่จดไว้ — ทั้งที่พิมพ์เอง จากสลิป หรือจาก Kip — จะถูกลบถาวร ส่วนบัญชี เป้าหมาย และแผนยังอยู่ ย้อนกลับไม่ได้นะ',
  'Keep them': 'เก็บไว้ก่อน',
  'All spending and slips are deleted.': 'ลบรายจ่ายและสลิปทั้งหมดแล้ว',
  'Couldn’t delete: {msg}': 'ลบไม่สำเร็จ: {msg}',

  // Everything Kip saved
  'Nothing saved yet.': 'ยังไม่มีอะไรจดไว้เลย',
  'Show older': 'ดูรายการเก่ากว่านี้',
  'Swipe left on any entry to delete it. Today’s money updates straight away.': 'ปัดซ้ายที่รายการไหนก็ได้เพื่อลบ เงินของวันนี้อัปเดตทันที',
  slip: 'สลิป',

  // Privacy policy
  'HeyKip · updated {date}': 'HeyKip · อัปเดต {date}',
  'What we keep': 'สิ่งที่เราเก็บ',
  'Your email, and the name and photo you add.': 'อีเมล และชื่อกับรูปที่ใส่เอง',
  'Your goal photos, and the promise you sign at setup.': 'รูปเป้าหมาย และลายเซ็นสัญญาที่เซ็นตอนเริ่มใช้',
  'Your plan: pay, payday, rent, bills, budgets and goals.': 'แผนการเงิน: เงินเดือน วันเงินเดือนออก ค่าห้อง บิล งบ และเป้าหมาย',
  'What you log: amount, category, note, time — and for slips, who you paid and the slip’s reference number.': 'สิ่งที่จด: ยอดเงิน หมวด โน้ต เวลา — และถ้ามาจากสลิป ก็มีชื่อคนรับเงินกับเลขที่รายการ',
  'When you agreed to let Kip read for you.': 'เวลาที่กดอนุญาตให้ Kip อ่านให้',
  'What we never keep': 'สิ่งที่เราไม่เก็บเลย',
  'Slip pictures — they stay in your Photos.': 'รูปสลิป — ยังอยู่ในแอปรูปภาพในเครื่อง',
  'Voice recordings — what you say becomes text, and the sound isn’t saved.': 'เสียงที่อัด — สิ่งที่พูดกลายเป็นข้อความ และไม่เก็บเสียงไว้',
  'Photos you didn’t add to HeyKip, your contacts, location or bank logins.': 'รูปที่ไม่ได้ใส่ใน HeyKip รายชื่อติดต่อ ตำแหน่ง หรือรหัสเข้าแอปธนาคาร',
  'Anything to sell. We don’t sell or share your data for ads.': 'ไม่เก็บไว้ขาย เราไม่ขายหรือแชร์ข้อมูลเพื่อโฆษณา',
  Why: 'เก็บไปทำไม',
  'To run your money plan and show your money — that’s the app you signed up for.': 'เพื่อทำแผนการเงินและแสดงเงินในแต่ละวัน — ซึ่งก็คือสิ่งที่แอปนี้ทำ',
  'Kip’s AI reading (Talk to Kip, slips) only with your Allow, and you can turn it off any time.': 'การอ่านด้วย AI ของ Kip (คุยกับ Kip, สลิป) ทำเฉพาะเมื่อกดอนุญาต และปิดได้ตลอด',
  'Who helps us': 'ใครช่วยเราบ้าง',
  'Supabase stores your account and data (servers in Singapore).': 'Supabase เก็บบัญชีและข้อมูล (เซิร์ฟเวอร์อยู่สิงคโปร์)',
  'Anthropic’s AI reads what you type or say to Kip and the slips you send, only when you allow it (servers in the USA). It deletes it within 30 days — longer only if its safety checks flag misuse — and doesn’t use it to train AI.':
    'AI ของ Anthropic อ่านสิ่งที่พิมพ์หรือพูดกับ Kip และสลิปที่ส่ง เฉพาะเมื่ออนุญาต (เซิร์ฟเวอร์อยู่สหรัฐฯ) ลบภายใน 30 วัน — เก็บนานกว่านั้นเฉพาะเมื่อระบบความปลอดภัยของเขาพบการใช้งานผิดกฎ — และไม่เอาไปฝึก AI',
  'Apple turns your voice into words when you tap the mic (Apple’s speech recognition).': 'Apple แปลงเสียงเป็นข้อความเมื่อกดไมค์ (ระบบรู้จำเสียงของ Apple)',
  'So your data does leave Thailand — each of them is bound to protect it.': 'ข้อมูลจึงถูกส่งออกนอกประเทศไทย — ทุกบริษัทมีหน้าที่ต้องปกป้องข้อมูลนี้',
  'How long': 'เก็บนานแค่ไหน',
  'Until you delete it. Delete one entry, all spending, or your whole account any time in Profile → Privacy & data.':
    'จนกว่าจะลบเอง ลบทีละรายการ ลบรายจ่ายทั้งหมด หรือลบบัญชีได้ตลอดที่ โปรไฟล์ → ความเป็นส่วนตัวและข้อมูล',
  'Your rights': 'สิทธิ์ตามกฎหมาย',
  'Under Thailand’s PDPA you can see, correct, take a copy of, or delete your data, and take back your consent.': 'ตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล (PDPA) ขอดู แก้ไข ขอสำเนา หรือลบข้อมูล และถอนความยินยอมได้',
  'Ask us at {email}. You can also complain to the Personal Data Protection Committee (PDPC).': 'ติดต่อเราได้ที่ {email} หรือร้องเรียนไปที่สำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคล (สคส.)',
  'Keeping it safe': 'ดูแลให้ปลอดภัย',
  'Encrypted connections, and every row is locked to your own account.': 'ส่งข้อมูลแบบเข้ารหัส และทุกรายการล็อกไว้ให้เฉพาะเจ้าของบัญชี',
  'If your data is ever leaked, we tell the PDPC within 72 hours, and tell you quickly if it could affect you.': 'ถ้าข้อมูลรั่วไหล เราจะแจ้ง สคส. ภายใน 72 ชั่วโมง และแจ้งให้รู้โดยเร็วถ้าอาจกระทบคุณ',
  'Google turns Kip’s replies into his voice when you talk to him out loud — only Kip’s words go, nothing else about you (servers outside Thailand).': 'Google เปลี่ยนคำตอบของ Kip เป็นเสียงตอนคุยด้วยเสียง ส่งไปแค่คำพูดของ Kip ไม่มีข้อมูลอื่นของคุณ (เซิร์ฟเวอร์อยู่นอกประเทศไทย)',
  'RevenueCat checks your Plus subscription with Apple. It gets your account number and what you bought, never your money or spending.': 'RevenueCat ตรวจการสมัคร Plus กับ Apple ได้แค่เลขบัญชีผู้ใช้กับสิ่งที่ซื้อ ไม่เห็นเงินหรือรายจ่ายของคุณ',
  'Your sign-in is kept in your iPhone’s Keychain, and your photos are private to you.': 'การเข้าสู่ระบบเก็บไว้ใน Keychain ของ iPhone และรูปของคุณเห็นได้แค่คุณคนเดียว',
};

export default th;
