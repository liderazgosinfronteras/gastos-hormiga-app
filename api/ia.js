// /api/ia — función de Vercel. Recibe el texto (y la foto) desde la app,
// comprueba que el usuario haya iniciado sesión y llama a la API de Gemini.
// Tu clave de Google vive solo aquí, en las variables de entorno de Vercel.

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

  // 2) Armamos el mensaje para Gemini.
  const { prompt, mode, tier, image } = req.body || {};
  if (typeof prompt !== "string" || !prompt || prompt.length > 20000) return res.status(400).json({ error: "prompt" });

  const parts = [];
  if (image && typeof image.data === "string") {
    if (image.data.length > 4_000_000) return res.status(413).json({ error: "imagen_grande" });
    const tipo = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(image.type) ? image.type : "image/jpeg";
    parts.push({ inline_data: { mime_type: tipo, data: image.data } });
  }
  parts.push({ text: prompt + (mode === "json" ? "\n\nResponde únicamente con el JSON, sin texto antes ni después." : "") });

  const model = tier === "quick" && !image ? "gemini-2.0-flash-lite" : "gemini-2.0-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;

  // 3) Llamamos a Gemini.
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { maxOutputTokens: 800 }
    })
  });
  if (r.status === 429) return res.status(429).json({ error: "ocupado" });
  if (!r.ok) return res.status(502).json({ error: "ia", detalle: (await r.text()).slice(0, 300) });
  const j = await r.json();
  const text = j.candidates?.[0]?.content?.parts?.filter(p => p.text).map(p => p.text).join("") || "";
  res.status(200).json({ text });
}
