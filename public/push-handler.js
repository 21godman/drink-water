/* global self, URL */

// Notifications may only open this app, whatever URL the payload carries. The
// scope ends with "/", so other sites on the same origin do not match either.
function appUrl(value) {
  const scope = self.registration.scope;
  try {
    const { href } = new URL(value, scope);
    if (href.startsWith(scope)) return href;
  } catch {
    // Fall back to the app itself below.
  }
  return scope;
}

const FALLBACK_MESSAGES = {
  "zh-TW": {
    title: "喵～本鯊魚貓探頭了 🦈",
    body: "你再不喝水，我就要游出來敲你螢幕囉喵",
  },
  en: {
    title: "Meow~ Shark-Cat is peeking 🦈",
    body: "Drink up before I swim out and tap your screen, meow",
  },
  th: {
    title: "เมี้ยว~ แมวฉลามแอบมองอยู่นะ 🦈",
    body: "รีบดื่มน้ำเลย ไม่งั้นเหมียวจะว่ายออกมาเคาะจอแล้วนะ",
  },
};

function resolveFallbackLanguage() {
  const nav = self.navigator;
  const candidates = Array.isArray(nav?.languages) && nav.languages.length > 0
    ? nav.languages
    : typeof nav?.language === "string" && nav.language
      ? [nav.language]
      : [];
  if (candidates.length === 0) return "zh-TW";
  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    const normalized = candidate.toLowerCase();
    if (normalized.startsWith("th")) return "th";
    if (normalized.startsWith("zh")) return "zh-TW";
    if (normalized.startsWith("en")) return "en";
  }
  return "en";
}

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }

  const fallback = FALLBACK_MESSAGES[resolveFallbackLanguage()];
  const title = typeof payload.title === "string" ? payload.title : fallback.title;
  const body = typeof payload.body === "string" ? payload.body : fallback.body;
  const targetUrl = appUrl(payload.url ?? "./");

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag:
        typeof payload.tag === "string"
          ? payload.tag
          : "drink-water-reminder",
      icon: new URL("icons/pwa-192x192.png?v=2", self.registration.scope).href,
      badge: new URL("icons/pwa-192x192.png?v=2", self.registration.scope).href,
      data: { url: targetUrl },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = appUrl(event.notification.data?.url ?? "./");

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (clients) => {
        const client = clients.find(({ url }) =>
          url.startsWith(self.registration.scope),
        );
        if (!client) return self.clients.openWindow(targetUrl);
        // A window this worker does not control yet refuses to navigate; it
        // still shows the app, so focusing it is enough.
        await client.navigate(targetUrl).catch(() => undefined);
        return client.focus();
      }),
  );
});
