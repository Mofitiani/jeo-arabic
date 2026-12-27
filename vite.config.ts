import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";

// Writes /sw.js after the build: it keeps the built files on the device so /arena opens with no internet.
// Only the arena page registers it. Pages always try the network first, so an update is picked up when online.
function offline(): Plugin {
  return {
    name: "offline", apply: "build",
    generateBundle: { order: "post", handler(_, bundle) {
      const files = Object.keys(bundle).filter(f => /\.(js|css|woff2)$/.test(f)).map(f => "/" + f).sort();
      const id = createHash("sha1").update(files.join()).digest("hex").slice(0, 10);
      this.emitFile({ type: "asset", fileName: "sw.js", source: `const CACHE = "saha-${id}", FILES = ${JSON.stringify(files)};
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(async c => {
  await c.addAll(FILES);
  await c.put("/index.html", await fetch("/arena", { cache: "reload" }));
  await self.skipWaiting();
})));
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("saha-") && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
const page = req => new Promise((ok, no) => {
  const saved = () => caches.match("/index.html").then(r => r ? ok(r) : no(new Error("offline")));
  const t = setTimeout(saved, 3000);                      // a connected network with no internet can hang
  fetch(req).then(r => { clearTimeout(t); r.status >= 500 ? saved() : ok(r); }, () => { clearTimeout(t); saved(); });
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (e.request.mode === "navigate") e.respondWith(page(e.request));
  else if (FILES.includes(u.pathname)) e.respondWith(caches.match(u.pathname).then(r => r || fetch(e.request)));
});
` });
    } }
  };
}

// `npm run build:file`: The floor alone in one HTML file (script, styles and font inside), for opening straight from disk
function oneFile(): Plugin {
  return {
    name: "one-file", enforce: "post",
    generateBundle: { order: "post", handler(_, bundle) {
      const html = bundle["saha.html"] as any; let s = String(html.source);
      for (const [n, f] of Object.entries(bundle) as [string, any][]) {
        if (n === "saha.html") continue;
        if (n.endsWith(".css")) s = s.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${f.source}</style>`);
        if (n.endsWith(".js")) s = s.replace(/<script type="module"[^>]*><\/script>/, () => `<script type="module">${f.code.replace(/<\/script/g, "<\\/script")}</script>`);
        delete bundle[n];
      }
      html.source = s;
    } }
  };
}

export default defineConfig(({ mode }) => mode === "file"
  ? { plugins: [react(), oneFile()], build: { outDir: "saha", assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false, rollupOptions: { input: "saha.html" } } }
  : { plugins: [react(), offline()] });
