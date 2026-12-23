export type NotificationLanguage = "en" | "zh-TW" | "th";

export type NotificationMessage = {
  title: string;
  body: string;
};

export const notificationMessages: Record<
  NotificationLanguage,
  readonly NotificationMessage[]
> = {
  "zh-TW": [
    {
      title: "喵～本鯊魚貓探頭了 🦈",
      body: "你再不喝水，我就要游出來敲你螢幕囉喵",
    },
    {
      title: "我伸出 8 隻小手手了喵 🐙",
      body: "每一隻都在指你桌上的水杯，快喝一口啦",
    },
    {
      title: "喵嗚！人類含水量警報 🚨",
      body: "再這麼乾下去，本喵要把你拖進水族箱泡水了",
    },
    {
      title: "本海豹貓滾過來了喵 🦭",
      body: "我用圓圓肚皮發誓，現在這口水喝下去超爽",
    },
    {
      title: "喵～新夥伴在等你耶 ✨",
      body: "多喝幾口達標，我就能帶神秘貓朋友游進來囉",
    },
    {
      title: "喵？你是仙人掌嗎 🌵",
      body: "不是的話，乖乖聽本喵的話去喝口水",
    },
    {
      title: "咖啡不能算喝水喵 ☕",
      body: "本喵盯著你很久了，白開水在旁邊委屈到不行",
    },
    {
      title: "你已讀水杯 3 小時了喵 👀",
      body: "本喵合理懷疑，你心裡現在只有手搖飲對吧",
    },
    {
      title: "鏟屎的，喝水了 🐾",
      body: "本喵親自叫你一次，不准裝作沒聽到喔",
    },
    {
      title: "再不喝我就推倒水杯喵 😼",
      body: "我的小肉球已經放上去了，你自己決定喔",
    },
  ],
  en: [
    {
      title: "Meow~ Shark-Cat is peeking 🦈",
      body: "Drink up before I swim out and tap your screen, meow",
    },
    {
      title: "I raised all 8 little paws meow 🐙",
      body: "Every single one is pointing at your cup, take a sip",
    },
    {
      title: "Meow! Human hydration alert 🚨",
      body: "Stay this dry and I'm dragging you into my fish tank",
    },
    {
      title: "Seal Cat rolling in, meow 🦭",
      body: "I swear on my chubby belly this sip will feel amazing",
    },
    {
      title: "Meow~ A new buddy is waiting ✨",
      body: "Sip up to hit your goal so I can bring a mystery cat over",
    },
    {
      title: "Meow? Are you a cactus 🌵",
      body: "If not, listen to your cat and take a sip right now",
    },
    {
      title: "Coffee doesn't count, meow ☕",
      body: "I've been watching you, and your plain water looks sad",
    },
    {
      title: "Left your cup on read again, meow 👀",
      body: "I'm starting to suspect you only love boba now",
    },
    {
      title: "Hey human, drink up 🐾",
      body: "You get one royal meow reminder, don't pretend you missed it",
    },
    {
      title: "Sip now or I knock it over, meow 😼",
      body: "My paw is already on your cup, your call human",
    },
  ],
  th: [
    {
      title: "เมี้ยว~ แมวฉลามแอบมองอยู่นะ 🦈",
      body: "รีบดื่มน้ำเลย ไม่งั้นเหมียวจะว่ายออกมาเคาะจอแล้วนะ",
    },
    {
      title: "เหมียวชูทั้ง 8 หนวดแล้วนะ 🐙",
      body: "ทุกหนวดชี้ไปที่แก้วน้ำบนโต๊ะเลย จิบหน่อยเมี้ยว",
    },
    {
      title: "เมี้ยว! สัญญาณเตือนมนุษย์ขาดน้ำ 🚨",
      body: "ถ้าแห้งกว่านี้ เหมียวจะลากลงมาแช่ในตู้ปลาแล้วนะ",
    },
    {
      title: "แมวแมวน้ำกลิ้งมาแล้วเมี้ยว 🦭",
      body: "เหมียวเอาพุงกลมๆ รับรองเลยว่าน้ำจิบนี้สดชื่นสุดๆ",
    },
    {
      title: "เมี้ยว~ เพื่อนใหม่รออยู่นะ ✨",
      body: "จิบให้ครบเป้า เดี๋ยวเหมียวพาเพื่อนแมวลึกลับว่ายมาหา",
    },
    {
      title: "เมี้ยว? คุณเป็นกระบองเพชรเหรอ 🌵",
      body: "ถ้าไม่ใช่ เชื่อฟังเหมียวแล้วรีบดื่มน้ำเดี๋ยวนี้เลย",
    },
    {
      title: "กาแฟไม่นับเป็นน้ำเปล่านะเมี้ยว ☕",
      body: "เหมียวแอบดูอยู่นานแล้ว น้ำเปล่าข้างๆ น้อยใจแย่แล้วนะ",
    },
    {
      title: "อ่านไม่ตอบแก้วน้ำมา 3 ชั่วโมงแล้วเมี้ยว 👀",
      body: "เหมียวเริ่มสงสัยแล้วนะว่าในใจมีแต่ชานมไข่มุก",
    },
    {
      title: "ทาสแมว ดื่มน้ำได้แล้ว 🐾",
      body: "เจ้านายเรียกเองรอบเดียวนะ ห้ามแกล้งไม่ได้ยินล่ะ",
    },
    {
      title: "ไม่ดื่มเดี๋ยวเหมียวปัดแก้วตกโต๊ะนะ 😼",
      body: "อุ้งเท้าวางบนแก้วแล้วนะ ทาสเลือกเอาเองเลยเมี้ยว",
    },
  ],
};

export function isNotificationLanguage(
  value: unknown,
): value is NotificationLanguage {
  return value === "en" || value === "zh-TW" || value === "th";
}

export function notificationMessage(
  language: unknown,
  random: () => number = Math.random,
): NotificationMessage {
  const selectedLanguage = isNotificationLanguage(language)
    ? language
    : "zh-TW";
  const messages = notificationMessages[selectedLanguage];
  const randomValue = Math.max(0, Math.min(random(), 0.999999999));
  return messages[Math.floor(randomValue * messages.length)];
}
