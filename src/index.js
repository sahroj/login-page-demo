const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Content-Type": "application/json; charset=utf-8"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders });
}
function randomHex(bytes = 16) {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return [...a].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function hashPassword(password, salt) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode(salt), iterations: 210000, hash: "SHA-256" }, key, 256);
  return [...new Uint8Array(bits)].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function sessionUser(request, env) {
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const row = await env.DB.prepare(
    "SELECT u.id, u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at > datetime('now')"
  ).bind(await sha256(token)).first();
  return row || null;
}
async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function body(request) {
  try { return await request.json(); } catch { return {}; }
}
function validEmail(email) {
  return typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/health") return json({ ok: true, service: "qr-studio-api" });

      if (url.pathname === "/api/auth/register" && request.method === "POST") {
        const { email, password } = await body(request);
        if (!validEmail(email) || typeof password !== "string" || password.length < 10) {
          return json({ error: "Enter a valid email and password of at least 10 characters." }, 400);
        }
        const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM users").first();
        if (count.n > 0) return json({ error: "The owner account is already registered. Please log in." }, 409);
        const id = crypto.randomUUID(), salt = randomHex(16);
        const passwordHash = await hashPassword(password, salt);
        await env.DB.prepare("INSERT INTO users (id,email,password_hash,password_salt) VALUES (?,?,?,?)")
          .bind(id, email.trim().toLowerCase(), passwordHash, salt).run();
        const token = randomHex(32), expires = new Date(Date.now() + 7 * 86400000).toISOString().replace("T", " ").slice(0, 19);
        await env.DB.prepare("INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)")
          .bind(await sha256(token), id, expires).run();
        return json({ token, user: { id, email: email.trim().toLowerCase() } }, 201);
      }

      if (url.pathname === "/api/auth/login" && request.method === "POST") {
        const { email, password } = await body(request);
        if (!validEmail(email) || typeof password !== "string") return json({ error: "Invalid email or password." }, 400);
        const user = await env.DB.prepare("SELECT id,email,password_hash,password_salt FROM users WHERE email=?")
          .bind(email.trim().toLowerCase()).first();
        if (!user || await hashPassword(password, user.password_salt) !== user.password_hash)
          return json({ error: "Invalid email or password." }, 401);
        const token = randomHex(32), expires = new Date(Date.now() + 7 * 86400000).toISOString().replace("T", " ").slice(0, 19);
        await env.DB.prepare("INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)")
          .bind(await sha256(token), user.id, expires).run();
        return json({ token, user: { id: user.id, email: user.email } });
      }

      if (url.pathname === "/api/auth/me" && request.method === "GET") {
        const user = await sessionUser(request, env);
        return user ? json({ user }) : json({ error: "Unauthorized" }, 401);
      }
      if (url.pathname === "/api/auth/logout" && request.method === "POST") {
        const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
        if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await sha256(token)).run();
        return json({ ok: true });
      }

      const user = await sessionUser(request, env);
      if (!user) return json({ error: "Unauthorized" }, 401);

      if (url.pathname === "/api/qr" && request.method === "GET") {
        const rows = await env.DB.prepare(
          "SELECT id,title,content_type,content,foreground_color,background_color,size,created_at,updated_at FROM qr_codes WHERE user_id=? ORDER BY created_at DESC LIMIT 100"
        ).bind(user.id).all();
        return json({ items: rows.results });
      }
      if (url.pathname === "/api/qr" && request.method === "POST") {
        const b = await body(request);
        const allowed = ["url", "text", "wifi", "email"];
        const size = Number(b.size || 256);
        if (!b.title || !b.content || !allowed.includes(b.content_type) || ![180,256,360,512].includes(size))
          return json({ error: "Invalid QR code details." }, 400);
        const id = crypto.randomUUID();
        await env.DB.prepare("INSERT INTO qr_codes (id,user_id,title,content_type,content,foreground_color,background_color,size) VALUES (?,?,?,?,?,?,?,?)")
          .bind(id,user.id,String(b.title).slice(0,120),b.content_type,String(b.content),b.foreground_color || "#17284b",b.background_color || "#ffffff",size).run();
        return json({ id }, 201);
      }
      const match = url.pathname.match(/^\/api\/qr\/([a-f0-9-]+)$/i);
      if (match && request.method === "DELETE") {
        const result = await env.DB.prepare("DELETE FROM qr_codes WHERE id=? AND user_id=?").bind(match[1],user.id).run();
        return result.meta.changes ? json({ ok: true }) : json({ error: "QR code not found." }, 404);
      }
      return json({ error: "Not found" }, 404);
    } catch (err) {
      return json({ error: "Server error", detail: env.ENVIRONMENT === "development" ? String(err) : undefined }, 500);
    }
  }
};
