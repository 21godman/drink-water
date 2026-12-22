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
      title: "鯊魚貓探頭了 🦈",
      body: "你再不喝水，牠就要游出來敲你螢幕囉",
    },
    {
      title: "章魚貓伸出 8 隻手 🐙",
      body: "全部都指著你桌上的水杯，快喝一口喵",
    },
    {
      title: "水族箱警報：人類缺水 🚨",
      body: "再這樣乾下去，我要幫你放進海裡泡一下了",
    },
    {
      title: "海豹貓滾過來了 🦭",
      body: "牠用圓圓肚皮發誓，這口水喝下去超爽",
    },
    {
      title: "再達標就能開新夥伴 ✨",
      body: "現在喝幾口，神秘海洋貓貓離你就更近一步喵",
    },
    {
      title: "你是仙人掌嗎 🌵",
      body: "不是的話，拜託現在喝口水",
    },
    {
      title: "咖啡不能算喝水喔 ☕",
      body: "好啦我知道你很忙，但白開水正在旁邊哭",
    },
    {
      title: "已讀水杯 3 小時 👀",
      body: "它已經開始懷疑你是不是只愛手搖飲了",
    },
    {
      title: "鏟屎的，喝水了 🐾",
      body: "本喵親自提醒一次，沒有第二次喔",
    },
    {
      title: "再不喝我就推倒水杯 😼",
      body: "你自己決定要不要先喝兩口",
    },
  ],
  en: [
    {
      title: "Shark-Cat is peeking 🦈",
      body: "Drink up before he swims out to tap your screen",
    },
    {
      title: "Octopus Cat raised 8 arms 🐙",
      body: "Every single one is pointing at your cup, take a sip meow",
    },
    {
      title: "Tank alert: human running dry 🚨",
      body: "Keep this up and we're dunking you in the ocean",
    },
    {
      title: "Seal Cat rolled over 🦭",
      body: "Swears on its chubby belly that this sip will feel amazing",
    },
    {
      title: "New tank buddy waiting ✨",
      body: "Take a few sips and swim closer to your next mystery cat",
    },
    {
      title: "Are you a cactus 🌵",
      body: "If not, please drink some water right now",
    },
    {
      title: "Coffee doesn't count as water ☕",
      body: "I know you're busy, but plain water is crying in the corner",
    },
    {
      title: "Left your cup on read 👀",
      body: "It's starting to think you only love boba now",
    },
    {
      title: "Hey human, drink up 🐾",
      body: "You get one royal meow reminder, don't waste it",
    },
    {
      title: "Sip now or I knock it over 😼",
      body: "Your call, but this paw is already raised",
    },
  ],
  th: [
    {
      title: "แมวฉลามแอบมองอยู่ 🦈",
      body: "รีบดื่มน้ำนะ ไม่งั้นน้องจะว่ายออกมาเคาะจอแล้ว",
    },
    {
      title: "แมวหมึกยักษ์ชู 8 หนวด 🐙",
      body: "ทุกหนวดชี้ไปที่แก้วน้ำบนโต๊ะคุณแล้ว จิบหน่อยเมี้ยว",
    },
    {
      title: "สัญญาณเตือนตู้ปลา: มนุษย์ขาดน้ำ 🚨",
      body: "ถ้าแห้งกว่านี้ จะพาไปแช่น้ำทะเลแล้วนะ",
    },
    {
      title: "แมวแมวน้ำกลิ้งมาหา 🦭",
      body: "ขอเอาพุงกลมๆ รับรองว่าน้ำจิบนี้สดชื่นสุดๆ",
    },
    {
      title: "เพื่อนใหม่กำลังรออยู่ ✨",
      body: "จิบน้ำอีกนิด น้องแมวทะเลลึกลับก็ใกล้เข้ามาแล้วเมี้ยว",
    },
    {
      title: "คุณเป็นกระบองเพชรหรือเปล่า 🌵",
      body: "ถ้าไม่ใช่ ช่วยดื่มน้ำตอนนี้เลยนะ",
    },
    {
      title: "กาแฟไม่นับเป็นน้ำเปล่านะ ☕",
      body: "รู้ว่ายุ่งอยู่ แต่น้ำเปล่าร้องไห้อยู่ข้างๆ แล้ว",
    },
    {
      title: "อ่านไม่ตอบแก้วน้ำมา 3 ชั่วโมง 👀",
      body: "แก้วเริ่มสงสัยแล้วว่าคุณรักแต่ชานมไข่มุก",
    },
    {
      title: "ทาสแมว ดื่มน้ำได้แล้ว 🐾",
      body: "เจ้านายเตือนรอบเดียวนะ ไม่มีรอบสอง",
    },
    {
      title: "ไม่ดื่มเดี๋ยวปัดแก้วตกโต๊ะนะ 😼",
      body: "เลือกเอาเลยว่าจะจิบก่อนหรือให้น้องปัด",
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
