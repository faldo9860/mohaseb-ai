// Service Worker — المحاسب الذكي
// التحديثات توصل فوراً: ملفات التطبيق (index/app.js/styles/config)
// من الشبكة الأول دايماً، والكاش بديل بس لو مفيش نت.
// البيانات نفسها دايماً من Supabase (مش بتتخزن هنا).
const CACHE = "mohaseb-v41";
const SHELL = [
  "./",
  "./index.html",
  "./styles.css?v=41",
  "./config.js?v=41",
  "./app.js?v=41",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
];
// ملفات لازم تبقى أحدث نسخة دايماً (شبكة أولاً)
const NETWORK_FIRST = /(?:^|\/)(?:index\.html|app\.js|styles\.css|config\.js|manifest\.webmanifest|sw\.js)$/;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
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

  // التنقل وملفات التطبيق: الشبكة الأول عشان أي تحديث يوصل فوراً،
  // والكاش بديل لو مفيش نت
  if (request.mode === "navigate" || NETWORK_FIRST.test(url.pathname)) {
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(
              request.mode === "navigate" ? "./index.html" : request, copy));
          }
          return res;
        })
        .catch(() => caches.match(
          request.mode === "navigate" ? "./index.html" : request, { ignoreSearch: true }))
    );
    return;
  }

  // باقي الملفات (أيقونات ومكتبة Supabase من CDN): كاش الأول ثم شبكة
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
