// Приём заявок с сайта и отправка их в WhatsApp через GREEN-API.
// Работает в Cloudflare Workers. Ключи хранятся в настройках воркера, а не в этом файле и не на сайте:
//   GREEN_API_URL  адрес apiUrl из кабинета GREEN-API
//   GREEN_ID       idInstance
//   GREEN_TOKEN    apiTokenInstance (тип Secret)
//   WA_TO          номер, куда присылать заявки, только цифры: 77076161818
//   SITE_ORIGIN    адрес сайта, например https://example.kz (несколько через запятую)

const MAX_TEXT = 10000;
const WINDOW = 10 * 60 * 1000, PER_WINDOW = 5;
// Память одного экземпляра воркера: простая защита от повторов, не строгий лимит.
const hits = new Map(), done = new Map();

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = (env.SITE_ORIGIN || "").split(",").map(s => s.trim().replace(/\/$/, "")).filter(Boolean);
    const headers = {
      "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0] || "null",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    };
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });

    if (!allowed.includes(origin)) return reply(403, { ok: false, error: "origin" });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST") return reply(405, { ok: false, error: "method" });

    const raw = await request.text();
    if (raw.length > MAX_TEXT * 2) return reply(413, { ok: false, error: "size" });
    let b;
    try { b = JSON.parse(raw); } catch { return reply(400, { ok: false, error: "json" }); }
    const text = typeof b?.text === "string" ? b.text.trim() : "";
    const phone = String(b?.phone ?? "").replace(/\D/g, "");
    const id = String(b?.id ?? "");
    if (b?.website) return reply(200, { ok: true }); // скрытое поле заполняют только роботы
    if (!text || text.length > MAX_TEXT || phone.length < 10 || phone.length > 15 || !/^[A-Z0-9]{4,12}$/.test(id))
      return reply(400, { ok: false, error: "fields" });

    const now = Date.now(), key = `${id}:${phone}`;
    for (const [k, t] of done) if (now - t > WINDOW) done.delete(k);
    for (const [k, list] of hits) if (now - list.at(-1) > WINDOW) hits.delete(k);
    if (done.has(key)) return reply(200, { ok: true }); // эту заявку уже отправили
    const ip = request.headers.get("CF-Connecting-IP") || "?";
    const recent = (hits.get(ip) || []).filter(t => now - t < WINDOW);
    if (recent.length >= PER_WINDOW) return reply(429, { ok: false, error: "limit" });
    hits.set(ip, [...recent, now]);

    try {
      const r = await fetch(`${env.GREEN_API_URL.replace(/\/$/, "")}/waInstance${env.GREEN_ID}/sendMessage/${env.GREEN_TOKEN}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatId: `${env.WA_TO.replace(/\D/g, "")}@c.us`, message: `${text}\n\nОтветить покупателю: https://wa.me/${phone}` }),
        signal: AbortSignal.timeout(10000)
      });
      const answer = await r.json().catch(() => null);
      if (!r.ok || !answer?.idMessage) {
        console.error("GREEN-API", r.status); // без текста заявки и ключей
        return reply(502, { ok: false, error: "whatsapp" });
      }
    } catch (e) {
      console.error("GREEN-API", e.name);
      return reply(502, { ok: false, error: "whatsapp" });
    }
    done.set(key, now);
    return reply(200, { ok: true });
  }
};
