// Service Worker — المحاسب الذكي
// بيخزن ملفات التطبيق عشان يفتح بسرعة ويشتغل لو النت قطع لحظياً.
// البيانات نفسها دايماً من Supabase (مش بتتخزن هنا).
const CACHE = "mohaseb-v19";
const SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./config.js",
  "./app.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // طلبات Supabase (بيانات ودخول) دايماً من الشبكة، عمرها ما تتخزن
  if (url.hostname.endsWith(".supabase.co")) return;

  // صفحات التنقل: الشبكة الأول عشان التحديثات توصل، والكاش بديل لو مفيش نت
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put("./index.html", copy));
          return res;
        })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }

  // باقي الملفات (CSS/JS/أيقونات ومكتبة Supabase من CDN): كاش الأول ثم شبكة
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
