// plataforma.js — conecta la app con Supabase (login y datos) y con /api/ia (la IA).
// La app llama a claude.use("db" | "user" | "sample" | "dictation"); aquí se implementan esas piezas.
(() => {
  const cfg = window.CONFIG || {};
  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  window.sb = sb;

  // ---------- Login ----------
  let listo; const sesionLista = new Promise(r => (listo = r));
  let sesion = null;
  const $ = id => document.getElementById(id);

  function mostrarLogin(ver) {
    $("login").hidden = !ver;
    $("app").hidden = ver;
  }
  async function iniciar() {
    const { data } = await sb.auth.getSession();
    sesion = data.session;
    if (sesion) { mostrarLogin(false); listo(sesion); } else mostrarLogin(true);
    sb.auth.onAuthStateChange((_e, s) => {
      const antes = sesion; sesion = s;
      if (s && !antes) { mostrarLogin(false); listo(s); }
      if (!s && antes) location.reload();
    });
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("loginF").addEventListener("submit", async e => {
      e.preventDefault();
      const email = $("loginE").value.trim(); if (!email) return;
      $("loginB").disabled = true; $("loginM").textContent = "Enviando…";
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
      $("loginB").disabled = false;
      $("loginM").textContent = error ? "No se pudo enviar: " + error.message : "Listo. Revisa tu correo y abre el enlace para entrar.";
    });
    $("salir").addEventListener("click", () => sb.auth.signOut());
    iniciar();
  });

  // ---------- Base de datos (imita la API que usa la app) ----------
  const CAMPOS = ["tipo", "monto", "descripcion", "fecha", "categoria", "ambito", "intencion", "destino", "creado"];
  let cacheMov = null; const oyentesCol = new Set(); const oyentesDoc = new Map();
  const uid = () => sesion.user.id;
  const col = () => "data/users/" + uid();

  function snapCol() {
    return { docs: (cacheMov || []).map(r => ({ id: r.id, data: () => Object.freeze({ ...r }) })), metadata: { fromCache: false } };
  }
  async function cargarMov() {
    const { data, error } = await sb.from("movimientos").select("*").order("fecha", { ascending: true });
    if (error) throw error;
    cacheMov = data.map(r => { const o = { id: r.id }; for (const k of CAMPOS) o[k] = r[k]; o.monto = Number(o.monto); return o; });
    for (const f of oyentesCol) f(snapCol());
  }
  async function leerAjuste(clave) {
    const { data, error } = await sb.from("ajustes").select("data").eq("clave", clave).maybeSingle();
    if (error) throw error;
    return data ? data.data : null;
  }
  function avisarDoc(clave, valor) {
    for (const f of oyentesDoc.get(clave) || []) f({ exists: valor != null, data: () => valor, metadata: { fromCache: false } });
  }
  function ruta(p) {
    const base = col() + "/";
    if (p.startsWith(base + "lists/ajustes/")) return { t: "ajustes", clave: p.slice((base + "lists/ajustes/").length) };
    if (p.startsWith(base)) return { t: "mov", id: p.slice(base.length) };
    throw new Error("Ruta no válida: " + p);
  }
  const db = {
    collection(p) {
      return {
        onSnapshot(cb, err) {
          oyentesCol.add(cb);
          if (cacheMov) cb(snapCol()); else cargarMov().catch(e => err && err(e));
          return () => oyentesCol.delete(cb);
        }
      };
    },
    doc(p) {
      const r = ruta(p);
      return {
        async set(obj) {
          if (r.t === "mov") {
            const fila = { id: r.id, user_id: uid() }; for (const k of CAMPOS) if (k in obj) fila[k] = obj[k];
            const { error } = await sb.from("movimientos").upsert(fila); if (error) throw error;
            await cargarMov();
          } else {
            const { error } = await sb.from("ajustes").upsert({ user_id: uid(), clave: r.clave, data: obj }); if (error) throw error;
            avisarDoc(r.clave, obj);
          }
        },
        async delete() {
          if (r.t === "mov") { const { error } = await sb.from("movimientos").delete().eq("id", r.id); if (error) throw error; await cargarMov(); }
          else { const { error } = await sb.from("ajustes").delete().eq("clave", r.clave); if (error) throw error; avisarDoc(r.clave, null); }
        },
        onSnapshot(cb, err) {
          if (r.t !== "ajustes") return () => {};
          if (!oyentesDoc.has(r.clave)) oyentesDoc.set(r.clave, new Set());
          oyentesDoc.get(r.clave).add(cb);
          leerAjuste(r.clave).then(v => cb({ exists: v != null, data: () => v, metadata: { fromCache: false } })).catch(e => err && err(e));
          return () => oyentesDoc.get(r.clave).delete(cb);
        }
      };
    }
  };
  // Si otra pestaña o dispositivo cambia algo, recargar al volver a la app.
  document.addEventListener("visibilitychange", () => { if (!document.hidden && sesion && cacheMov) cargarMov().catch(() => {}); });

  // ---------- IA (pasa por /api/ia, que guarda tu clave en secreto) ----------
  const aBase64 = b => new Promise((ok, mal) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(",")[1]); fr.onerror = mal; fr.readAsDataURL(b); });
  async function pedirIA(prompt, opts = {}, modo = "text") {
    const cuerpo = { prompt, mode: modo, tier: opts.modelTier || "default" };
    if (opts.images && opts.images[0]) cuerpo.image = { type: opts.images[0].type || "image/jpeg", data: await aBase64(opts.images[0]) };
    const r = await fetch("/api/ia", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + sesion.access_token },
      body: JSON.stringify(cuerpo)
    });
    if (r.status === 429) throw { code: "rate_limited" };
    if (!r.ok) throw { code: "error", message: "IA no disponible (" + r.status + ")" };
    return (await r.json()).text || "";
  }
  const sample = async (prompt, opts) => ({ text: await pedirIA(prompt, opts, "text"), truncated: false });
  sample.json = async (prompt, opts) => {
    const t = await pedirIA(prompt, opts, "json");
    return JSON.parse((t.match(/\{[\s\S]*\}/) || ["{}"])[0]);
  };
  sample.limits = async () => ({ images: true });

  // ---------- Dictado (micrófono del navegador, si existe) ----------
  function crearDictado() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return null;
    let rec = null, fParcial = () => {}, fFinal = () => {}, fEstado = () => {};
    return {
      onPartial(f) { fParcial = f; }, onFinal(f) { fFinal = f; }, onState(f) { fEstado = f; },
      start() {
        rec = new SR(); rec.lang = "es-CL"; rec.interimResults = true; rec.continuous = false;
        rec.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) fFinal({ text: t }); else fParcial({ text: t }); } };
        rec.onstart = () => fEstado({ state: "listening" });
        rec.onend = () => fEstado({ state: "idle", reason: "stopped" });
        return new Promise((ok, mal) => { rec.onerror = ev => { fEstado({ state: "idle", reason: ev.error }); if (ev.error === "not-allowed") mal({ code: "not_granted" }); }; rec.start(); ok(); });
      },
      async stop() { if (rec) rec.stop(); }
    };
  }

  window.claude = {
    async use(nombre) {
      if (nombre === "db") { await sesionLista; return db; }
      if (nombre === "user") { await sesionLista; return { id: async () => uid() }; }
      if (nombre === "sample") { await sesionLista; return sample; }
      if (nombre === "dictation") return crearDictado();
      return null;
    }
  };

  if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
})();
