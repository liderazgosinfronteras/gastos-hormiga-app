// /api/ia — función de Vercel. Recibe el texto (y la foto) desde la app,
// comprueba que el usuario haya iniciado sesión y llama a la API de Claude.
// Tu clave de Anthropic vive solo aquí, en las variables de entorno de Vercel.

const usos = new Map(); // límite simple: 60 llamadas por hora por usuario (por instancia)

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "metodo" });

  // 1) ¿Quién llama? Validamos su sesión con Supabase.
  const auth = req.headers.authorization || "";
  const u = await fetch(`${process.env.SUPABASE_URL}/auth/v1/user`, {
    headers: { Authorization: auth, apikey: process.env.SUPABASE_ANON_KEY }
  });
  if (!u.ok) return res.status(401).json({ error: "sin_sesion" });
  const usuario = await u.json();

  const ahora = Date.now(), hora = 3600e3;
  const lista = (usos.get(usuario.id) || []).filter(t => ahora - t < hora);
  if (lista.length >= 60) return res.status(429).json({ error: "limite" });
  lista.push(ahora); usos.set(usuario.id, lista);

  // 2) Armamos el mensaje para Claude.
  const { prompt, mode, tier, image } = req.body || {};
  if (typeof prompt !== "string" || !prompt || prompt.length > 20000) return res.status(400).json({ error: "prompt" });
  const content = [];
  if (image && typeof image.data === "string") {
    if (image.data.length > 4_000_000) return res.status(413).json({ error: "imagen_grande" });
    const tipo = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(image.type) ? image.type : "image/jpeg";
    content.push({ type: "image", source: { type: "base64", media_type: tipo, data: image.data } });
  }
  content.push({ type: "text", text: prompt + (mode === "json" ? "\n\nResponde únicamente con el JSON, sin texto antes ni después." : "") });

  const model = tier === "quick" && !image ? "claude-haiku-4-5-20251001" : "claude-sonnet-4-6";

  // 3) Llamamos a Claude.
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json"
    },
    body: JSON.stringify({ model, max_tokens: 800, messages: [{ role: "user", content }] })
  });
  if (r.status === 429) return res.status(429).json({ error: "ocupado" });
  if (!r.ok) return res.status(502).json({ error: "ia", detalle: (await r.text()).slice(0, 300) });
  const j = await r.json();
  const text = (j.content || []).filter(c => c.type === "text").map(c => c.text).join("");
  res.status(200).json({ text });
}
