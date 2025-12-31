import express from "express";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { Resend } from "resend";

dotenv.config();

const app = express();
app.use(express.json({ limit: "20kb" }));

const resend = new Resend(process.env.RESEND_API_KEY);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


app.use("/assets", express.static(path.join(__dirname, "assets")));
app.use("/images", express.static(path.join(__dirname, "images")));
app.use("/webfonts", express.static(path.join(__dirname, "webfonts")));
app.use(express.urlencoded({ extended: false }));


app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// Basit in-memory rate limit (local için yeterli)
// Prod’da Upstash/Redis önerilir
const hits = new Map(); // ip -> [timestamps]
function rateLimit(ip, limit = 5, windowMs = 60_000) {
  const now = Date.now();
  const arr = hits.get(ip) || [];
  const fresh = arr.filter((t) => now - t < windowMs);
  fresh.push(now);
  hits.set(ip, fresh);
  return fresh.length <= limit;
}
// ✅ 1 saat içinde aynı kişi 1 kez (IP + email)
const lastSent = new Map(); // key -> timestamp(ms)
const ONE_HOUR = 60 * 60 * 1000;

function cooldownKey(ip, email) {
  return `${ip}|${String(email || "").trim().toLowerCase()}`;
}

function canSendNow(key) {
  const now = Date.now();
  const last = lastSent.get(key);
  if (last && now - last < ONE_HOUR) return false;
  return true;
}

function markSent(key) {
  lastSent.set(key, Date.now());
}

// (opsiyonel) map büyümesin diye temizlik
setInterval(() => {
  const now = Date.now();
  for (const [k, t] of lastSent.entries()) {
    if (now - t > ONE_HOUR * 2) lastSent.delete(k);
  }
}, 30 * 60 * 1000);

function getClientIp(req) {
  const xf = req.headers["x-forwarded-for"];
  if (typeof xf === "string" && xf.length) return xf.split(",")[0].trim();
  return req.socket?.remoteAddress || "unknown";
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// API endpoint
app.post("/api/contact", async (req, res) => {
  try {
    const ip = getClientIp(req);

    if (!rateLimit(ip)) {
      return res.status(429).json({ error: "Çok fazla istek. Lütfen biraz sonra tekrar deneyin." });
    }

    const { name, email, message, website } = req.body || {};

    // Honeypot (botlar doldurur)
    if (website && String(website).trim() !== "") {
      return res.status(200).json({ ok: true });
    }

    const n = String(name || "").trim();
    const e = String(email || "").trim();
    const m = String(message || "").trim();

    const key = cooldownKey(ip, e);
if (!canSendNow(key)) {
  return res.status(429).json({
    error: "Aynı kişi 1 saat içinde yalnızca 1 kez mesaj gönderebilir. Lütfen daha sonra tekrar deneyin.",
  });
}

    if (n.length < 2 || n.length > 80) return res.status(400).json({ error: "İsim geçersiz." });
    if (e.length < 5 || e.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
      return res.status(400).json({ error: "Email geçersiz." });
    if (m.length < 10 || m.length > 4000) return res.status(400).json({ error: "Mesaj geçersiz." });

    const to = process.env.CONTACT_TO_EMAIL;
    const from = process.env.CONTACT_FROM_EMAIL;

    if (!process.env.RESEND_API_KEY || !to || !from) {
      return res.status(500).json({ error: "ENV ayarları eksik (.env kontrol et)." });
    }

    const { data, error } = await resend.emails.send({
      from,
      to: [to],
      subject: `İletişim Formu: ${n}`,
      replyTo: e,
      text: `İsim: ${n}\nEmail: ${e}\nIP: ${ip}\n\nMesaj:\n${m}`,
      html: `
        <h3>İletişim Formu</h3>
        <p><b>İsim:</b> ${escapeHtml(n)}</p>
        <p><b>Email:</b> ${escapeHtml(e)}</p>
        <p><b>IP:</b> ${escapeHtml(ip)}</p>
        <p><b>Mesaj:</b></p>
        <pre style="white-space:pre-wrap">${escapeHtml(m)}</pre>
      `,
    });

    if (error) {
      console.error(error);
      return res.status(500).json({ error: "Email gönderilemedi (Resend hatası)." });
    }
    markSent(key);
    return res.status(200).json({ ok: true, id: data?.id });
    
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Email gönderilemedi." });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`✅ Site + API çalışıyor: http://localhost:${PORT}`);
});

