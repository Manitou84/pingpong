/* =====================================================================================
   Ping Pong — gruppo di amici: classifica, schede giocatore, partite, tornei.
   Dati in tabelle pp_* con regole di accesso nel database (vedi supabase_pingpong.sql):
   ognuno vede solo il proprio gruppo, dopo che l'amministratore l'ha accettato.
   ===================================================================================== */
"use strict";
// Numero di questa versione dell'app. Ogni versione ha una copia in v/<numero>/:
// gli amici usano la versione «rilasciata» dallo sviluppatore, lo sviluppatore usa sempre l'ultima.
const VERSIONE = 15;
const COPIA = "f7b62fce094d";   // impronta di questa copia: la scrive pubblica.sh, uguale a copia.txt; se sul sito è diversa c'è un aggiornamento
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const dlab = iso => { const d = new Date(iso + "T12:00:00"); return `${d.getDate()} ${MESI[d.getMonth()]}`; };
const isoLocale = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const COLORS = ["#F9C74F", "#9DB7F2", "#A7E3B9", "#F5B7C5", "#D9C2F5", "#FDE68A", "#BAE6FD", "#FBCFE8", "#C7D2FE", "#FECACA"];
const initials = n => (n || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase();
function toast(t) { const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 2600); }

/* ---------- stato ---------- */
const S = { session: null, groups: [], g: null, data: null, tab: "dash", sub: null };
try { S.session = JSON.parse(localStorage.getItem("pp-session") || "null"); } catch (e) { }
// con Face ID «forte» la sessione si salva solo cifrata (vedi FID più sotto)
const saveSession = () => { try { if (FID.forte()) { localStorage.removeItem("pp-session"); FID.sigilla(S.session).catch(() => { }); } else localStorage.setItem("pp-session", JSON.stringify(S.session)); } catch (e) { } };

/* ---------- rete ---------- */
class ApiError extends Error { constructor(st, m) { super(m); this.status = st; } }
async function req(method, path, { body, auth = true, prefer } = {}) {
  const headers = { apikey: CONFIG.supabaseKey, "Content-Type": "application/json" };
  headers.Authorization = "Bearer " + (auth && S.session ? await token() : CONFIG.supabaseKey);
  if (prefer) headers.Prefer = prefer;
  let r;
  try { r = await fetch(CONFIG.supabaseUrl + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined }); }
  catch (e) { throw new ApiError(0, "Serve la connessione a internet"); }
  const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch (e) { }
  if (!r.ok) { const e = new ApiError(r.status, (j && (j.message || j.msg || j.error_description || j.error)) || "Errore " + r.status); e.code = j && (j.error_code || j.code); throw e; }
  return j;
}
function setSession(s) { s.exp = Date.now() + (Number(s.expires_in || 3600) - 120) * 1000; S.session = s; saveSession(); }
async function token() {
  if (Date.now() >= S.session.exp) {
    try {
      const r = await fetch(CONFIG.supabaseUrl + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: { apikey: CONFIG.supabaseKey, "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: S.session.refresh_token }) });
      if (!r.ok) throw new Error("x"); setSession(await r.json());
    } catch (e) { S.session = null; saveSession(); render(); throw new ApiError(401, "Accedi di nuovo"); }
  }
  return S.session.access_token;
}
const rpc = (fn, args) => req("POST", "/rest/v1/rpc/" + fn, { body: args || {} });
const uid = () => S.session && S.session.user && S.session.user.id;
const pageUrl = () => location.origin + location.pathname;
const LINK_APP = "https://manitou84.github.io/pingpong/";   // l'indirizzo ufficiale da copiare e condividere

/* ---------- avvio: link con il codice mandato dall'amministratore ---------- */
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => { });
const LINK = (() => { const p = new URLSearchParams(location.search); let l = { u: p.get("u"), c: p.get("c"), r: p.get("r") };
  if (l.u) {   // il codice non resta nella barra degli indirizzi, ma se la pagina si ricarica non va perso
    history.replaceState(null, "", location.pathname); try { sessionStorage.setItem("pp-link", JSON.stringify(l)); } catch (e) { }
  } else { try { l = JSON.parse(sessionStorage.getItem("pp-link")) || l; } catch (e) { } }
  return l; })();
const DOMINIO = "@utenti.pingpong.app";
const toEmail = u => (u.includes("@") ? u : u + DOMINIO).trim().toLowerCase();

/* ---------- Face ID (come nell'app del CdI): la passkey resta solo nell'iPhone ----------
   Dove l'iPhone lo permette (estensione PRF, iOS 18 o più recente) la passkey dà anche una chiave segreta:
   da lì si ricava la chiave AES che cifra la sessione salvata nel telefono. Senza volto non si apre.
   Dove PRF manca, Face ID fa da serratura dell'app. Supabase non c'entra: nessuna impostazione sul server.
   Se l'app resta in sottofondo più di un minuto, al ritorno chiede di nuovo Face ID. */
const FID = (() => {
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const rand = n => crypto.getRandomValues(new Uint8Array(n));
  let st = null, key = null;
  try { st = JSON.parse(localStorage.getItem("pp-bio") || "null"); } catch (e) { }
  const salva = () => { try { st ? localStorage.setItem("pp-bio", JSON.stringify(st)) : localStorage.removeItem("pp-bio"); } catch (e) { } };
  const nome = () => /iPhone/.test(navigator.userAgent) ? "Face ID" : /iPad|Macintosh/.test(navigator.userAgent) ? "Touch ID o Face ID" : "impronta o volto";
  async function chiave(out, salt) {
    const base = await crypto.subtle.importKey("raw", out, "HKDF", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt, info: new TextEncoder().encode("pingpong-sessione") },
      base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function chiedi() {
    const cred = await navigator.credentials.get({ publicKey: {
      challenge: rand(32), rpId: location.hostname, userVerification: "required", timeout: 60000,
      allowCredentials: [{ type: "public-key", id: unb64(st.credId) }],
      extensions: { prf: { eval: { first: unb64(st.salt) } } } } });
    const r = cred.getClientExtensionResults && cred.getClientExtensionResults();
    return r && r.prf && r.prf.results && r.prf.results.first || null;
  }
  const F = {
    ok: !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext && crypto.subtle),
    nome, sbloccato: false,
    attivo: () => !!st, forte: () => !!(st && st.prf), utente: () => (st && st.user) || "",
    async disponibile() { try { return F.ok && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (e) { return false; } },
    // con la chiave segreta, la sessione si salva solo cifrata (in chiaro resta solo in memoria)
    async sigilla(sess) {
      if (!st || !st.prf || !key || !sess) return;
      const iv = rand(12), ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(sess)));
      st.iv = b64(iv); st.ct = b64(ct); salva();
    },
    async attiva(sess, user) {
      if (!(await F.disponibile())) throw new Error("Questo iPhone non ha " + nome() + " attivo (Impostazioni → Face ID e codice)");
      const salt = rand(32);
      const cred = await navigator.credentials.create({ publicKey: {
        challenge: rand(32), rp: { name: "Ping Pong", id: location.hostname },
        user: { id: rand(16), name: user || "ping pong", displayName: "Ping Pong · " + (user || "") },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required" },
        timeout: 60000, extensions: { prf: { eval: { first: salt } } } } });
      st = { credId: b64(cred.rawId), salt: b64(salt), prf: false, user };
      const ext = cred.getClientExtensionResults ? cred.getClientExtensionResults() : {};
      let out = ext.prf && ext.prf.results && ext.prf.results.first;
      if (!out && ext.prf && ext.prf.enabled) { try { out = await chiedi(); } catch (e) { } }   // alcuni iPhone la danno solo al primo uso
      if (out) { st.prf = true; key = await chiave(out, salt); await F.sigilla(sess); try { localStorage.removeItem("pp-session"); } catch (e) { } }
      F.sbloccato = true; salva();
      try { localStorage.setItem("pp-fid-chiesto", "1"); } catch (e) { }
    },
    disattiva() {
      if (st && st.prf && S.session) { try { localStorage.setItem("pp-session", JSON.stringify(S.session)); } catch (e) { } }   // la sessione torna salvata normale
      st = null; key = null; F.sbloccato = false; salva();
    },
    // restituisce la sessione decifrata (o null se Face ID fa solo da serratura)
    async sblocca() {
      const out = await chiedi();
      let sess = null;
      if (st.prf) {
        if (!out) throw new Error("Face ID non ha restituito la chiave: entra con la password");
        key = await chiave(out, unb64(st.salt));
        const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(st.iv) }, key, unb64(st.ct));
        sess = JSON.parse(new TextDecoder().decode(pt));
      }
      F.sbloccato = true; return sess;
    },
    blocca() { F.sbloccato = false; if (st && st.prf) { key = null; S.session = null; } },
    errore: e => (e && (e.name === "NotAllowedError" || e.name === "AbortError")) ? "Riconoscimento annullato o non riuscito: riprova"
      : (e && e.name === "OperationError") ? "Face ID non riconosciuto su questo iPhone: entra con la password" : (e && e.message) || "Non riuscito"
  };
  return F;
})();
const ICO_FID = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M9 9.5v1M15 9.5v1M12 9.5v3.5h-1"/><path d="M9.5 15.5c1.4 1 3.6 1 5 0"/></svg>`;

// Dopo il primo accesso con la password: proposta di attivare Face ID su questo iPhone (una volta sola).
function viewFidOffer() {
  $("#tabs").hidden = true; const n = FID.nome();
  $("#app").innerHTML = `<div class="hero"><div class="fid-big">${ICO_FID}</div><h1>Entra con ${n}</h1><p class="hint">La prossima volta entri guardando l'iPhone, senza scrivere la password. Vale solo per questo telefono.</p></div>
    <div class="card"><p class="err" id="f-err"></p><button class="btn pri" style="width:100%" id="f-go">Attiva ${n}</button></div>
    <button class="btn wide" id="f-no">Non ora</button>`;
  const fine = () => { try { localStorage.setItem("pp-fid-chiesto", "1"); } catch (e) { } render(); };
  $("#f-no").onclick = fine;
  $("#f-go").onclick = async () => {    // dal tocco sul pulsante: l'iPhone chiede Face ID solo così
    $("#f-go").disabled = true; $("#f-err").textContent = "";
    try { await FID.attiva(S.session, utenteDi(S.session)); toast(n + " attivato"); fine(); }
    catch (e) { $("#f-err").textContent = FID.errore(e); $("#f-go").disabled = false; }
  };
}
const utenteDi = sess => String((sess && sess.user && sess.user.email) || "").split("@")[0];
async function offriFid() {
  let chiesto = false; try { chiesto = !!localStorage.getItem("pp-fid-chiesto"); } catch (e) { }
  return !chiesto && !FID.attivo() && await FID.disponibile() ? viewFidOffer() : render();
}

/* ---------- accesso: Entra · Primo accesso (codice) · Nuova password (codice) ---------- */
function viewLogin(mode) {
  $("#tabs").hidden = true;
  mode = mode || (LINK && LINK.c ? "primo" : LINK && LINK.r ? "pw" : "login");
  const L = LINK || {}, val = (k) => esc(L[k] || "");
  const hero = (t, sub) => `<div class="hero"><img src="icons/icon-192.png" alt=""><h1>${t}</h1><p class="hint">${sub}</p></div>`;
  const uField = `<label class="f"><span>Nome utente</span><input id="l-u" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="nome.cognome" value="${val("u")}"></label>`;
  const conFid = mode === "login" && FID.attivo(), soloFid = conFid && !S.conPw;   // con Face ID attivo: solo Face ID, la password su richiesta
  if (soloFid) $("#app").innerHTML = `<div class="lockscr"><div class="lk-in">   <!-- come la schermata di sblocco dell'app CdI: tutto al centro, la password in fondo -->
      <img class="lk-logo" src="icons/icon-192.png" alt="">
      <p class="lk-app">Ping Pong</p>
      <h1 class="lk-hi">Bentornato!</h1>
      <button class="fid-big lk-face" id="l-fid" aria-label="Entra con ${FID.nome()}">${ICO_FID}</button>
      <p class="lk-tip">Tocca per entrare con ${FID.nome()}</p>
      <p class="err lk-err" id="l-ferr"></p></div>
      <button class="lk-pw" id="l-conpw">Usa la password</button></div>`;
  else if (mode === "login") $("#app").innerHTML = hero("Ping Pong", conFid ? "Bentornato!" : "Classifica, partite e tornei tra amici.")
    + (conFid ? `<button class="btn wide fid pri" id="l-fid">${ICO_FID}<span>Entra con ${FID.nome()}</span></button><p class="err" id="l-ferr" style="text-align:center;margin:0 14px"></p><p class="hint" style="text-align:center">oppure con la password</p>` : "")
    + `<div class="card">${uField}
      <label class="f"><span>Password, o codice di 6 cifre</span><input id="l-p" type="password" autocomplete="current-password"></label>
      <p class="hint" style="margin:-4px 0 8px">Prima volta? Scrivi il codice che ti ha mandato l'amministratore: poi scegli la tua password.</p>
      <p class="err" id="l-err"></p><button class="btn ${conFid ? "" : "pri"}" style="width:100%" id="l-go">Entra</button></div>
    <button class="btn wide" id="l-pw" style="background:none;color:var(--muted)">Password dimenticata: ho un codice</button>`;
  else if (mode === "primo") $("#app").innerHTML = hero("Primo accesso", "Inserisci il nome utente e il codice che ti ha mandato l'amministratore.") + `<div class="card">${uField}
      <label class="f"><span>Codice</span><input id="l-c" inputmode="numeric" autocomplete="one-time-code" autocorrect="off" spellcheck="false" placeholder="6 cifre" value="${val("c")}"></label>
      <p class="err" id="l-err"></p><button class="btn pri" style="width:100%" id="l-go">Avanti</button></div><button class="btn wide" id="l-back">Indietro</button>`;
  else if (mode === "scegli") $("#app").innerHTML = hero(`Ciao${S.attiva && S.attiva.nome ? " " + esc(S.attiva.nome) : ""}!`, "Il codice è giusto. Ora scegli la tua password e tienila a mente insieme al nome utente: ti serviranno anche se metti l'app sulla schermata Home.") + `<div class="card">
      <input type="hidden" id="l-u" value="${val("u")}" autocomplete="username">
      <label class="f"><span>Nome utente</span><input value="${val("u")}" disabled></label>
      <label class="f"><span>Password (almeno 8 caratteri)</span><input id="l-p" type="password" autocomplete="new-password"></label>
      <label class="f"><span>Ripeti la password</span><input id="l-p2" type="password" autocomplete="new-password"></label>
      <p class="err" id="l-err"></p><button class="btn pri" style="width:100%" id="l-go">Entra nel gruppo</button></div><button class="btn wide" id="l-back">Indietro</button>`;
  else $("#app").innerHTML = hero("Nuova password", "Inserisci il codice che ti ha mandato l'amministratore e scegli una password nuova.") + `<div class="card">${uField}
      <label class="f"><span>Codice</span><input id="l-c" inputmode="numeric" autocomplete="one-time-code" autocorrect="off" spellcheck="false" placeholder="6 cifre" value="${val("r")}"></label>
      <label class="f"><span>Nuova password (almeno 8 caratteri)</span><input id="l-p" type="password" autocomplete="new-password"></label>
      <label class="f"><span>Ripeti la password</span><input id="l-p2" type="password" autocomplete="new-password"></label>
      <p class="err" id="l-err"></p><button class="btn pri" style="width:100%" id="l-go">Salva e entra</button></div><button class="btn wide" id="l-back">Indietro</button>`;
  const err = t => { $("#l-err").textContent = t; $("#l-go").disabled = false; };
  if ($("#l-primo")) $("#l-primo").onclick = () => viewLogin("primo");
  if ($("#l-pw")) $("#l-pw").onclick = () => viewLogin("pw");
  if ($("#l-back")) $("#l-back").onclick = () => { S.attiva = null; viewLogin("login"); };
  if (conFid && $("#l-u") && !$("#l-u").value) $("#l-u").value = FID.utente();
  if ($("#l-conpw")) $("#l-conpw").onclick = () => { S.conPw = true; viewLogin("login"); };
  if ($("#l-fid")) $("#l-fid").onclick = async () => {    // dal tocco sul pulsante: l'iPhone chiede Face ID solo così
    $("#l-fid").disabled = true; $("#l-ferr").textContent = "";
    try { const sess = await FID.sblocca(); if (sess) S.session = sess; if (!S.session) throw new Error("Entra con la password"); return render(); }
    catch (e) { $("#l-ferr").textContent = FID.errore(e); $("#l-fid").disabled = false; }
  };
  const login = async (u, pw) => { const sess = await req("POST", "/auth/v1/token?grant_type=password", { auth: false, body: { email: toEmail(u), password: pw } });
    if (FID.forte()) { FID.disattiva(); try { localStorage.removeItem("pp-fid-chiesto"); } catch (e) { } }   // entrato con la password senza Face ID: va riattivato
    FID.sbloccato = true; setSession(sess); };
  const go = async () => {
    const u = ($("#l-u").value || "").trim().toLowerCase(), pw = $("#l-p") ? $("#l-p").value : "", c = $("#l-c") ? $("#l-c").value.trim() : "";
    if (!u) return err("Scrivi il nome utente");
    if ((mode === "scegli" || mode === "pw") && pw.length < 8) return err("La password deve avere almeno 8 caratteri");
    if ((mode === "scegli" || mode === "pw") && pw !== $("#l-p2").value) return err("Le due password non sono uguali");
    $("#l-go").disabled = true; $("#l-err").textContent = "";
    try {
      if (mode === "login") {
        if (!pw) return err("Scrivi la password o il codice");
        const cod = pw.replace(/[\s-]/g, "");
        if (/^\d{6}$/.test(cod)) {   // 6 cifre: non può essere una password (minimo 8 caratteri), è un codice dell'amministratore
          const [r, nome] = String(await rpc("pp_verifica_attivazione", { u, codice: cod }) || "").split("|");
          if (r === "ok") { S.attiva = { u, c: cod, nome: nome || "" }; return viewLoginScegli(u); }
          if (r === "utente") { LINK.u = u; LINK.r = cod; return viewLogin("pw"); }   // non è un primo accesso: forse è un codice per una nuova password
          return err({ scaduto: "Il codice è scaduto: chiedine uno nuovo all'amministratore.", bloccato: "Troppi tentativi sbagliati: il codice è stato annullato. Chiedine uno nuovo.",
            sbagliato: "Codice sbagliato. Controlla e riprova." }[r] || "Codice non valido");
        }
        try { await login(u, pw); } catch (e) { return err(e.status === 400 ? "Nome utente o password sbagliati" : /rate|limit/i.test(e.message) ? "Troppi tentativi: riprova tra un po'" : e.message); }
        return offriFid();
      }
      if (mode === "primo") {
        if (!c) return err("Scrivi il codice");
        const [r, nome] = String(await rpc("pp_verifica_attivazione", { u, codice: c }) || "").split("|");   // «ok|Nome» se il codice è giusto
        const msg = { utente: "Nome utente non trovato, o account già attivato: in quel caso usa «Entra».", scaduto: "Il codice è scaduto: chiedine uno nuovo all'amministratore.",
          bloccato: "Troppi tentativi sbagliati: il codice è stato annullato. Chiedine uno nuovo.", sbagliato: "Codice sbagliato. Controlla e riprova." }[r];
        if (msg) return err(msg);
        S.attiva = { u, c, nome: nome || "" }; LINK && (LINK.u = u); return viewLoginScegli(u);
      }
      if (mode === "scegli") {   // l'account lo crea il database (pp_attiva), poi si entra con la password appena scelta
        const r = await rpc("pp_attiva", { u: S.attiva.u, codice: S.attiva.c, pw });
        const msg = { utente: "Account già attivato o nome utente non trovato: entra con la password.", esiste: "Account già attivato: entra con la password.",
          scaduto: "Il codice è scaduto: chiedine uno nuovo all'amministratore.", bloccato: "Troppi tentativi sbagliati: il codice è stato annullato. Chiedine uno nuovo.",
          sbagliato: "Il codice non è più valido: torna indietro e riscrivilo." }[r];
        if (r !== "ok") return err(msg || "Non riuscito, riprova");
        FID.disattiva(); await login(S.attiva.u, pw); FID.sbloccato = true;
        S.attiva = null; try { sessionStorage.removeItem("pp-link"); } catch (e) { } LINK.u = LINK.c = LINK.r = null; return offriFid();
      }
      // nuova password
      if (!c) return err("Scrivi il codice");
      const ok = await rpc("pp_reimposta_password", { u, codice: c, nuova: pw });
      if (!ok) return err("Nome utente o codice non validi (o codice scaduto). Dopo 5 tentativi il codice viene annullato.");
      await login(u, pw); try { sessionStorage.removeItem("pp-link"); } catch (e) { } LINK.u = LINK.c = LINK.r = null; toast("Password cambiata"); return render();
    } catch (e) { err(e.message || "Non riuscito"); }
  };
  if ($("#l-go")) $("#l-go").onclick = go;
  $$("#app input").forEach(i => i.onkeydown = e => { if (e.key === "Enter") go(); });
  if (mode === "primo" && L.u && L.c && !viewLogin.tried) { viewLogin.tried = true; go(); }   // dal link: verifica subito il codice
}
function viewLoginScegli(u) { const keep = LINK; window.__u = u; viewLogin("scegli"); $("#l-u").value = u; $$("#app input[disabled]")[0].value = u; }

/* ---------- caricamento dati ---------- */
/* ---------- aspetto: tema colore e chiaro/scuro (salvati su questo telefono) ---------- */
const TEMI = [["oro", "Corona", "#E8BC55", "#2F56B0", "#14265C"], ["fuoco", "Forgia", "#F0934A", "#A63F12", "#4E1604"], ["rubino", "Drago", "#E9B25C", "#A81D2C", "#4F0710"], ["fucsia", "Rosa", "#EDA9AE", "#9A2558", "#470C2B"], ["viola", "Arcano", "#C7B2F5", "#5B31A6", "#27104F"], ["oceano", "Ghiaccio", "#A9D3EA", "#24638F", "#0D2D47"], ["smeraldo", "Foresta", "#D3BE66", "#24704A", "#0C3221"], ["lime", "Ossidiana", "#CDD3DE", "#4A5060", "#15181F"]];   // casate: chiave, nome, metallo, smalto chiaro e scuro   // casate: chiave, nome, metallo, smalto chiaro e scuro   // casate: chiave, nome, metallo, smalto chiaro e scuro   // casate: chiave, nome, metallo, smalto chiaro e scuro   // casate: chiave, nome, metallo, smalto chiaro e scuro
const leggiAspetto = () => { let t = "oro", m = "auto"; try { t = localStorage.getItem("pp-tema") || t; m = localStorage.getItem("pp-luce") || m; } catch (e) { } return { t: TEMI.some(x => x[0] === t) ? t : "oro", m }; };
const scuroIphone = matchMedia("(prefers-color-scheme: dark)");
function applicaAspetto() {
  const { t, m } = leggiAspetto(), h = document.documentElement;
  h.dataset.tema = t; h.dataset.luce = m === "auto" ? (scuroIphone.matches ? "scuro" : "chiaro") : m;
  h.style.background = "";
  requestAnimationFrame(() => {   // la barra di stato dell'iPhone prende il colore dello sfondo
    const bg = getComputedStyle(document.body).backgroundColor, mt = document.querySelector('meta[name="theme-color"]'); if (mt && bg) mt.content = bg; });
}
applicaAspetto();
// sfondi incisi: ognuno si sblocca con un'impresa (la magia è di tutti; lo sviluppatore li ha già tutti)
const SFONDI = [["magia", "Magia", null], ["elmo", "Elmo", "inarr"], ["lupo", "Lupo", "imbattuto"], ["stemma", "Stemma", "torneo"], ["castello", "Castello", "v50"], ["drago", "Drago", "leggenda"], ["mago", "Mago", "v100"], ["teschio", "Teschio", "v150"]];   // dalle imprese difficili, non dalle prime
const leggiSfondo = () => { try { const k = localStorage.getItem("pp-sfondo"); return SFONDI.some(x => x[0] === k) ? k : null; } catch (e) { return null; } };
const sfondoDi = imp => SFONDI.find(x => x[2] === imp);   // lo sfondo che un'impresa sblocca
const sfondoAperto = k => { const x = SFONDI.find(y => y[0] === k); return !!x && (!x[2] || !!(S.dev && S.dev.sviluppatore) || !!(S.data && S.data.serie && (S.data.serie.imp[uid()] || {})[x[2]])); };
function applicaSfondo() {
  const h = document.documentElement;
  if (S.session && S.dev && S.dev.sviluppatore && !leggiSfondo()) try { localStorage.setItem("pp-sfondo", "teschio"); } catch (e) { }
  // prima dell'accesso (Face ID compreso) e finché non ci sono i dati vale la scelta salvata su questo telefono
  const k = leggiSfondo(), noto = S.session && S.dev && S.data && S.data.serie;
  if (k && k !== "magia" && (!noto || sfondoAperto(k))) h.setAttribute("data-sfondo", k); else h.removeAttribute("data-sfondo");
}
function scegliSfondo(k) { try { localStorage.setItem("pp-sfondo", k); } catch (e) { } applicaSfondo(); draw(); }
applicaSfondo();
try { scuroIphone.addEventListener("change", applicaAspetto); } catch (e) { scuroIphone.addListener && scuroIphone.addListener(applicaAspetto); }

/* ---------- modalità sviluppatore ----------
   pp-dev in questo telefono: "1" = versione in sviluppo, "0" = lo sviluppatore prova la versione degli altri.
   Restituisce true se serve ricaricare la pagina per passare all'altra versione. */
async function sviluppo() {
  let d; try { d = await rpc("pp_sviluppo"); } catch (e) { return false; }
  if (!d) return false;
  S.dev = d; applicaSfondo(); if (window.DEMO_HANDLER) return false;   // versione di prova in chat: niente cambi di versione
  let f = null; try { f = localStorage.getItem("pp-dev"); } catch (e) { }
  const base = window.PP_BASE || "./";
  try {
    if (d.sviluppatore && f === null) { localStorage.setItem("pp-dev", "1"); if (base !== "./") { location.reload(); return true; } }
    if (!d.sviluppatore && f !== null) { localStorage.removeItem("pp-dev"); if (f === "1" && d.rilasciata && base === "./") { location.reload(); return true; } }
  } catch (e) { }
  return false;
}
async function loadGroups() {
  S.groups = await rpc("pp_my_groups") || [];
  let last = null; try { last = localStorage.getItem("pp-group"); } catch (e) { }
  const ok = S.groups.filter(g => g.status === "approved");
  S.g = ok.find(g => g.group_id === last) || ok[0] || null;
}
async function loadData() {
  const g = S.g.group_id, q = s => req("GET", "/rest/v1/" + s);
  const [grp, mem, mat, tor] = await Promise.all([q(`pp_groups?id=eq.${g}&select=*`), q(`pp_members?group_id=eq.${g}&select=*&order=requested_at`),
    q(`pp_matches?group_id=eq.${g}&select=*&order=played_on,created_at`), q(`pp_tournaments?group_id=eq.${g}&select=*&order=created_at.desc`)]);
  const inv = S.g.role === "admin" ? await rpc("pp_inviti", { g }).catch(() => []) : [];
  const dop = await q(`pp_doppi?group_id=eq.${g}&select=*&order=played_on,created_at`).catch(() => []);
  const rea = await q(`pp_reazioni?group_id=eq.${g}&select=*`).catch(() => []);
  const par = await q(`pp_parziali?group_id=eq.${g}&select=*`).catch(() => null);   // parziali dei tornei, visibili a tutti
  S.data = { group: grp[0], members: mem, matches: mat, tournaments: tor, invites: inv || [], doppi: (dop || []).map(doppio), reazioni: rea || [], parziali: par || [] };
  computeStats();
}

/* ---------- doppio: la partita 2 contro 2 si presenta come una partita normale
   (p1/p2 = primo giocatore di ogni coppia, a2/b2 = i compagni, giocatori = tutti e quattro) ---------- */
function doppio(d) {
  const w = v => v === "a" ? d.a1 : d.b1;
  return Object.assign({}, d, { doppio: true, p1: d.a1, p2: d.b1, tournament_id: null, winner: w(d.vince), giocatori: [d.a1, d.a2, d.b1, d.b2],
    proposta: d.proposta ? Object.assign({}, d.proposta, { winner: w(d.proposta.vince) }) : null });
}
const gioc = m => m.giocatori || [m.p1, m.p2];
const lato = (m, i) => { const D = S.data; return i === 1 ? (m.doppio ? `${D.name(m.p1)} e ${D.name(m.a2)}` : D.name(m.p1)) : (m.doppio ? `${D.name(m.p2)} e ${D.name(m.b2)}` : D.name(m.p2)); };
const tutte = D => D.matches.concat(D.doppi).sort((x, y) => x.played_on < y.played_on ? -1 : x.played_on > y.played_on ? 1 : (x.created_at < y.created_at ? -1 : 1));
const fn = (m, singolo, dop) => m.doppio ? dop : singolo;   // nome della funzione del database giusta

/* ---------- statistiche: Elo (1000 di partenza), percentuali, testa a testa ---------- */
/* ---------- peso di una partita: al meglio dei 3 set vale una volta e mezza una da 1 set ----------
   (2 o 3 set giocati = partita da 3 set; 1 set, o «solo chi ha vinto» = partita da 1 set)
   classifica: 30 punti in palio da 3 set, 20 da 1 set — esperienza: 10/30 da 3 set, 7/20 da 1 set; in doppio la metà */
const PREMIO_TORNEO = 20, PREMIO_SECONDO = 10, PREMIO_TERZO = 5;   // punti in classifica per il podio di un torneo concluso
// podio di un torneo finito: girone = primi tre della classifica; eliminazione = finale e semifinalisti sconfitti (terzi a pari merito)
function podioTorneo(t, st) {
  const c = st.champion; if (!c) return null;
  if (t.kind === "girone") { const r = st.rows; return { oro: [c], arg: r[1] ? [r[1].id] : [], bro: r[2] ? [r[2].id] : [] }; }
  const R = st.rounds, fin = R[R.length - 1][0], L = fin.a === c ? fin.b : fin.a;
  const bro = R.length > 1 ? R[R.length - 2].filter(m => m.a && m.b && m.win).map(m => m.win === m.a ? m.b : m.a).filter(x => x !== c && x !== L) : [];
  return { oro: [c], arg: L ? [L] : [], bro };
}
// premio in denaro facoltativo: il terzo riprende la quota (nell'eliminazione i terzi sono due), al secondo va un terzo del resto (mai meno della quota), al primo tutto il rimanente
const minPremio = kind => kind === "girone" ? 4 : 5;   // con meno giocatori nessuno vincerebbe davvero qualcosa
function montepremi(q, n, kind) {
  if (!q || n < minPremio(kind)) return null;
  const terzi = kind === "girone" ? 1 : 2, resto = q * (n - terzi), secondo = Math.max(q, Math.floor(resto / 3));
  return { tot: q * n, primo: resto - secondo, secondo, terzo: q, terzi };
}
function premioHtml(q, n, kind, pod) {
  const M = montepremi(q, n, kind), nm = ids => ids && ids.length ? ids.map(i => esc(S.data.name(i))).join(" e ") : "";
  if (!M) return `<p class="hint" style="margin:8px 0 0">Il premio parte da <b>${minPremio(kind)} giocatori</b>: ora ${n === 1 ? "è 1" : "sono " + n}.</p>`;
  const r = (ico, chi, v, nota) => `<div class="pr-r"><span>${ico} ${chi}${nota ? `<small>${nota}</small>` : ""}</span><b>${v} €</b></div>`;
  return `<div class="pr-tot"><b>${M.tot} €</b><small>${n} giocatori × ${q} €</small></div>${r("🥇", nm(pod && pod.oro) || "Primo", M.primo)}${r("🥈", nm(pod && pod.arg) || "Secondo", M.secondo)}${r("🥉", nm(pod && pod.bro) || (M.terzi > 1 ? "Terzi a pari merito" : "Terzo"), M.terzo, M.terzi > 1 ? "a testa: riprendono la quota" : "riprende la quota")}`;
}
const NOTA_PREMIO = "L'app tiene solo i conti: quote e premi ve li date voi, di persona.";
const peso = m => (m.sets || []).length >= 2 ? 3 : 2;
const kElo = m => 10 * peso(m);

/* ---------- stagioni: le classifiche valgono per l'anno solare (si azzerano il 31/12), i livelli no ---------- */
const ANNO = () => new Date().getFullYear();
const annoDi = d => +String(d || "").slice(0, 4);
// anni già finiti che hanno partite confermate (dal più recente)
const stagioniPassate = D => [...new Set(D.matches.concat(D.doppi).filter(m => m.status === "confirmed").map(m => annoDi(m.played_on)))].filter(a => a < ANNO()).sort((a, b) => b - a);
// classifiche di un anno passato, senza toccare quelle della stagione in corso
function stagione(anno) {
  const D = S.data; computeStats(anno);
  const r = { anno, ranking: D.ranking.filter(p => p.w + p.l), doppioRank: D.doppioRank, players: D.players,
    partite: D.matches.filter(m => m.status === "confirmed" && annoDi(m.played_on) === anno).length, doppi: D.doppi.filter(m => m.status === "confirmed" && annoDi(m.played_on) === anno).length,
    tornei: D.tournaments.filter(t => t.status !== "iscrizioni" && annoDi(t.created_at) === anno).map(t => ({ t, st: tourState(t) })) };
  computeStats(); return r;
}
function computeStats(anno) {
  anno = anno || ANNO();
  const D = S.data, P = {}; D.anno = anno;
  // punti esperienza (livelli): contano tutte le partite di sempre, non si azzerano
  D.xp = {}; const xp = (id, n) => D.xp[id] = (D.xp[id] || 0) + n;
  D.matches.filter(m => m.status === "confirmed").forEach(m => [m.p1, m.p2].forEach(id => xp(id, (id === m.winner ? 30 : 10) * peso(m) / 3)));
  D.doppi.filter(m => m.status === "confirmed").forEach(m => m.giocatori.forEach((id, i) => xp(id, ((i < 2) === (m.vince === "a") ? 15 : 5) * peso(m) / 3)));
  D.tutte = tutte(D); D.serie = serie(D);
  Object.entries(D.serie.xpExtra).forEach(([id, n]) => xp(id, n));   // bonus esperienza: serie vincenti e taglie incassate
  D.members.filter(m => m.status === "approved").forEach((m, i) => P[m.user_id] = { id: m.user_id, name: m.display_name, color: COLORS[i % COLORS.length], role: m.role, avatar: m.avatar,
    elo: 1000, delta: 0, hist: [], w: 0, l: 0, dw: 0, dl: 0, ns: 0, sw: 0, sl: 0, pw: 0, pl: 0, form: [], best: 0, cur: 0, dec: [0, 0], h2h: {}, tw: 0, tf: 0 });
  const name = id => (P[id] || D.members.find(m => m.user_id === id) || { display_name: "?" }).name || (D.members.find(m => m.user_id === id) || {}).display_name || "?";
  D.name = name;
  const conf = D.matches.filter(m => m.status === "confirmed" && annoDi(m.played_on) === anno);
  // premio torneo: chi vince una giostra conclusa prende punti in classifica, subito dopo l'ultima partita del torneo
  const premioT = {};
  D.tournaments.filter(t => t.status === "concluso").forEach(t => { const st = tourState(t), ult = conf.filter(m => m.tournament_id === t.id).pop();
    const pd = podioTorneo(t, st); if (!pd || !ult) return;
    premioT[ult.id] = (premioT[ult.id] || []).concat(pd.oro.map(id => [id, PREMIO_TORNEO]), pd.arg.map(id => [id, PREMIO_SECONDO]), pd.bro.map(id => [id, PREMIO_TERZO])); });
  conf.forEach(m => {
    const A = P[m.p1], B = P[m.p2]; if (!A || !B) return;
    const aw = m.winner === m.p1, W = aw ? A : B, L = aw ? B : A;
    const ea = 1 / (1 + Math.pow(10, (B.elo - A.elo) / 400)), sa = aw ? 1 : 0;
    const nSet = m.sets.length, k = kElo(m);
    const d = Math.round(k * (sa - ea)); A.elo += d; B.elo -= d; A.delta = d; B.delta = -d;
    W.w++; L.l++; if (nSet) { A.ns++; B.ns++; }
    m.sets.forEach(([x, y]) => { A.pw += x; A.pl += y; B.pw += y; B.pl += x; if (x > y) { A.sw++; B.sl++; } else { B.sw++; A.sl++; } });
    [W, L].forEach(p => { p.form.push(p === W ? "W" : "L"); });
    W.cur = W.cur > 0 ? W.cur + 1 : 1; L.cur = L.cur < 0 ? L.cur - 1 : -1; W.best = Math.max(W.best, W.cur);
    if (W.cur === 5 || W.cur === 10) { const b = W.cur === 5 ? 2 : 5; W.elo += b; W.delta += b; W.bonus = (W.bonus || 0) + b; }   // bonus in classifica: 5 e 10 vittorie di fila in singolo
    (premioT[m.id] || []).forEach(([c, b]) => { const X = P[c]; if (!X) return; X.elo += b; X.delta = (X === A || X === B ? X.delta : 0) + b; X.premioT = (X.premioT || 0) + b; });
    A.hist.push(A.elo); B.hist.push(B.elo);
    if (nSet >= 3) { const a = m.sets.filter(([x, y]) => x > y).length, b = nSet - a; if (Math.abs(a - b) === 1) { W.dec[0]++; W.dec[1]++; L.dec[1]++; } }
    const h = (p, o) => p.h2h[o.id] = p.h2h[o.id] || [0, 0]; h(W, L)[0]++; h(L, W)[1]++;
  });
  D.tournaments.filter(t => t.status !== "iscrizioni" && annoDi(t.created_at) === anno).forEach(t => { const st = tourState(t); if (st.champion && P[st.champion]) P[st.champion].tw++; if (st.finalists) st.finalists.forEach(f => { if (f !== st.champion && P[f]) P[f].tf++; }); });
  // classifica del doppio: ogni coppia vale la media dei due, e i compagni guadagnano o perdono gli stessi punti
  const Dp = {}; Object.values(P).forEach(p => Dp[p.id] = { id: p.id, name: p.name, color: p.color, avatar: p.avatar, elo: 1000, delta: 0, w: 0, l: 0 });
  D.doppi.filter(m => m.status === "confirmed" && annoDi(m.played_on) === anno).forEach(m => {
    const A = [Dp[m.a1], Dp[m.a2]], B = [Dp[m.b1], Dp[m.b2]]; if (A.concat(B).some(x => !x)) return;
    const ra = (A[0].elo + A[1].elo) / 2, rb = (B[0].elo + B[1].elo) / 2, aw = m.vince === "a";
    const d = Math.round(kElo(m) * ((aw ? 1 : 0) - 1 / (1 + Math.pow(10, (rb - ra) / 400))));
    A.forEach(x => { x.elo += d; x.delta = d; aw ? x.w++ : x.l++; }); B.forEach(x => { x.elo -= d; x.delta = -d; aw ? x.l++ : x.w++; });
    [m.a1, m.a2].forEach(id => aw ? P[id].dw++ : P[id].dl++); [m.b1, m.b2].forEach(id => aw ? P[id].dl++ : P[id].dw++);
  });
  D.doppioRank = Object.values(Dp).filter(p => p.w + p.l).sort((a, b) => b.elo - a.elo || (b.w - b.l) - (a.w - a.l));
  D.players = P;
  D.trofei = {};   // vittorie contro la nemica giurata, di sempre
  D.matches.concat(D.doppi).filter(m => m.status === "confirmed").forEach(m => vittoriaRivale(m).forEach(w => D.trofei[w] = (D.trofei[w] || 0) + 1));
  D.ranking = Object.values(P).sort((a, b) => b.elo - a.elo || (b.w - b.l) - (a.w - a.l));
  // «La mia classifica»: tutti i giocatori, ma contando solo le partite giocate da quando sono entrato io nel gruppo
  const io = D.members.find(m => m.user_id === uid()), dal = io && io.approved_at ? isoLocale(io.approved_at) : null;
  D.mine = null;
  if (dal && conf.some(m => m.played_on < dal)) {
    const Q = {}; Object.values(P).forEach(p => Q[p.id] = { id: p.id, name: p.name, color: p.color, elo: 1000, delta: 0, w: 0, l: 0 });
    conf.filter(m => m.played_on >= dal).forEach(m => {
      const A = Q[m.p1], B = Q[m.p2]; if (!A || !B) return;
      const aw = m.winner === m.p1, ea = 1 / (1 + Math.pow(10, (B.elo - A.elo) / 400)), k = kElo(m);
      const d = Math.round(k * ((aw ? 1 : 0) - ea)); A.elo += d; B.elo -= d; A.delta = d; B.delta = -d; (aw ? A : B).w++; (aw ? B : A).l++;
    });
    D.mine = { dal, ranking: Object.values(Q).sort((a, b) => b.elo - a.elo || (b.w - b.l) - (a.w - a.l)) };
  }
  // le partite contano subito; se una viene contestata esce dalla classifica finché non la confermano tutti: qui quelle che mancano a me
  D.tutte = tutte(D);
  D.toConfirm = D.tutte.filter(m => m.status === "pending" && !m.diretta && !m.non_giocata && gioc(m).includes(uid()) && !(m.conferme || []).includes(uid()));
  // qualcuno dice che non si è mai giocata: decidono gli altri giocatori (o l'amministratore)
  D.maiGiocate = D.tutte.filter(m => m.status === "pending" && m.non_giocata && gioc(m).includes(uid()) && m.contestata_da !== uid());
  // correzioni proposte da altri su partite già confermate: le confermo io se sono uno dei due giocatori
  D.toFix = D.tutte.filter(m => m.proposta && m.status === "confirmed" && gioc(m).includes(uid()) && !(m.proposta_ok || []).includes(uid()));
  // partite di più di 7 giorni fa: le approva anche l'amministratore
  D.isAdmin = (D.members.find(m => m.user_id === uid()) || {}).role === "admin";
  D.daApprovare = D.isAdmin ? D.tutte.filter(m => m.status === "pending" && m.serve_admin && !m.admin_ok) : [];
  D.daFare = D.toConfirm.length + D.toFix.length + D.maiGiocate.length + D.daApprovare.filter(m => !D.toConfirm.includes(m)).length;
  // tornei in cui sono invitato e non ho ancora risposto
  D.invitiT = D.tournaments.filter(t => t.status === "iscrizioni" && t.players.includes(uid()) && !(t.iscritti || []).includes(uid()) && !(t.rifiutati || []).includes(uid()));
  D.isAdmin = (D.members.find(m => m.user_id === uid()) || {}).role === "admin";
}

/* ---------- tornei: girone (classifica) ed eliminazione diretta (tabellone) ---------- */
function tourState(t, M = S.data.matches) {
  const ms = M.filter(m => m.tournament_id === t.id && m.status === "confirmed");
  if (t.kind === "girone") {
    const tab = {}; t.players.forEach(p => tab[p] = { id: p, g: 0, w: 0, sd: 0, pd: 0 });
    ms.forEach(m => { [m.p1, m.p2].forEach(p => { if (tab[p]) tab[p].g++; }); if (tab[m.winner]) tab[m.winner].w++;
      const a = m.sets.filter(([x, y]) => x > y).length, b = m.sets.length - a, px = m.sets.reduce((s, [x]) => s + x, 0), py = m.sets.reduce((s, [, y]) => s + y, 0);
      if (tab[m.p1]) { tab[m.p1].sd += a - b; tab[m.p1].pd += px - py; } if (tab[m.p2]) { tab[m.p2].sd += b - a; tab[m.p2].pd += py - px; } });
    const rows = Object.values(tab).sort((a, b) => b.w - a.w || b.sd - a.sd || b.pd - a.pd);
    const total = t.players.length * (t.players.length - 1) / 2, done = new Set(ms.map(m => [m.p1, m.p2].sort().join())).size;
    const pairs = []; for (let i = 0; i < t.players.length; i++) for (let j = i + 1; j < t.players.length; j++) {
      const a = t.players[i], b = t.players[j], key = [a, b].sort().join(); if (!ms.some(m => [m.p1, m.p2].sort().join() === key)) pairs.push({ a, b, key: "g:" + key }); }
    return { rows, total, done, open: pairs, champion: done === total && total ? rows[0].id : null, finalists: null };
  }
  // eliminazione diretta: il turno 0 sta in bracket.r0 (coppie; null = turno libero), i turni dopo si ricavano dai risultati
  const rounds = [];
  let cur = (t.bracket && t.bracket.r0 || []).map(x => ({ a: x[0], b: x[1] }));
  for (let r = 0; cur.length; r++) {
    cur.forEach((m, i) => { m.key = `r${r}m${i}`; const mm = ms.find(x => x.round_key === m.key);
      // turno libero solo se l'avversario manca davvero (non se deve ancora uscire dal turno prima)
      if (!m.wait && m.a && !m.b) m.win = m.a; else if (!m.wait && m.b && !m.a) m.win = m.b; else if (mm && m.a && m.b) { m.win = mm.winner; m.match = mm; }
      if (!m.win && M.some(x => x.tournament_id === t.id && x.round_key === m.key && x.status === "pending")) m.pend = true; });
    rounds.push(cur);
    if (cur.length === 1) break;
    const nx = []; for (let i = 0; i < cur.length; i += 2) nx.push({ a: cur[i].win || null, b: cur[i + 1] ? cur[i + 1].win || null : null, wait: !cur[i].win || (cur[i + 1] && !cur[i + 1].win) });
    nx.forEach(m => { if (m.wait) { m.pa = !m.a; m.pb = !m.b; } });
    cur = nx;
  }
  const fin = rounds[rounds.length - 1] && rounds[rounds.length - 1][0];
  const open = rounds.flat().filter(m => m.a && m.b && !m.win && !m.wait);
  return { rounds, open, champion: fin && fin.win && !fin.wait ? fin.win : null, finalists: fin && fin.a && fin.b ? [fin.a, fin.b] : null };
}
function seedBracket(players) {
  const P = S.data.players, ps = [...players].sort((a, b) => (P[b] ? P[b].elo : 0) - (P[a] ? P[a].elo : 0));
  let n = 1; while (n < ps.length) n *= 2;
  const order = n => { let o = [1]; while (o.length < n) { const m = o.length * 2 + 1; o = o.flatMap(x => [x, m - x]); } return o; };   // 1-8, 4-5, 2-7, 3-6…
  const slots = order(n).map(s => ps[s - 1] || null), pairs = [];
  for (let i = 0; i < n; i += 2) pairs.push([slots[i], slots[i + 1]]);
  return { r0: pairs };
}

/* ---------- schermate ---------- */
const ICONS = { dash: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>', classifica: '<path d="M8 21V10M16 21V4M4 21v-6M12 21v-8M20 21v-3"/>', partite: '<path d="M12 6.5C10 4.8 7 4.2 3 4.5v13.8c4-.3 7 .3 9 2 2-1.7 5-2.3 9-2V4.5c-4-.3-7 .3-9 2zM12 6.5v13.8"/>',
  nuova: '<path d="M17.4 15.1L6.4 4.1 3.3 3.3l.8 3.1 11 11M19.6 13.4l-6.2 6.2M16.6 16.6l4 4"/><path d="M13.4 8.3l4.2-4.2 3.1-.8-.8 3.1-4.2 4.2M8.3 13.4l-1.7 1.7M10.6 15.7l-1.7 1.7M4.4 13.4l6.2 6.2M7.4 16.6l-4 4"/>', tornei: '<path d="M8 4h8v4a4 4 0 0 1-8 0zM6 5H4v1a3 3 0 0 0 3 3M18 5h2v1a3 3 0 0 1-3 3M12 12v4M8 20h8M10 16h4v4h-4z"/>',
  gruppo: '<path d="M5.7 6.3V2.7l2 1.6L9 2.2l1.3 2.1 2-1.6v3.6z"/><path d="M6 8.4a3.1 3.1 0 1 0 6 0"/><path d="M2.8 20.8c0-3.8 2.5-6 6.2-6s6.2 2.2 6.2 6z"/><path d="M15.3 6.4a2.9 2.9 0 1 1 .3 5.5M17.2 14.6c2.6.4 4.1 2.5 4.1 6.2h-2.9"/>' };
// lo stemma illustrato nel titolo di ogni pagina, uno per ogni voce della barra (disegni in style.css)
const stemma = k => { k = k || S.tab; k = k === "classifica" ? "partite" : ICONS[k] ? k : "dash"; return `<span class="stemma s-${k}" aria-hidden="true"></span>`; };
function tabsBar() {
  const D = S.data, n = { dash: impreseNuove().length, partite: D.daFare, tornei: D.invitiT.length };
  $("#tabs").hidden = false;
  $("#tabs").innerHTML = [["dash", "Blasone"], ["partite", "Cronache"], ["nuova", "Duello"], ["tornei", "Giostre"], ["gruppo", "Gilda"]].map(([k, l]) =>
    `<button data-tab="${k}" class="${S.tab === k || (k === "partite" && S.tab === "classifica") ? "on" : ""}"><svg viewBox="0 0 24 24">${ICONS[k]}</svg><span class="tl">${l}</span>${n[k] ? `<span class="dot">${n[k]}</span>` : ""}</button>`).join("");
  $$("#tabs [data-tab]").forEach(b => b.onclick = () => { S.tab = b.dataset.tab === "partite" ? "classifica" : b.dataset.tab; S.sub = null; S.daDash = false; S.risultatoT = false; S.ritorno = null; S.profilo = false; S.scelta = null; S.pickD = null; S.idee = null; draw(); scrollTo(0, 0); });
}
// avatar: il disegno scelto (avatars.js) oppure l'iniziale su un colore
/* ---------- la mossa si potenzia con il livello: cornice bronzo (Lv 3-4), argento (5-6), oro (7-8), aura di fuoco (9) ---------- */
const aura = p => { if (!p || !p.id || !S.data || !S.data.xp) return ""; if (S.data.tutte && sfottoOk(p.id) && pietrificato(p.id)) return " petra"; if (S.data.serie && (S.data.serie.cur[p.id] || 0) >= 8) return " aura4"; const n = livello(p.id).n; return n >= 9 ? " aura4" : n >= 7 ? " aura3" : n >= 5 ? " aura2" : n >= 3 ? " aura1" : ""; };
const av = (p, sz) => { const A = p && p.avatar && window.AVATARS && AVATARS[p.avatar], dim = sz ? `width:${sz}px;height:${sz}px;` : "";
  return A ? `<span class="av img${aura(p)}" style="${dim}">${A.svg}</span>` : `<span class="av" style="background:${p ? p.color : "#555"};${dim}">${esc(initials(p ? p.name : "?"))}</span>`; };

/* ---------- rivalità: ogni mossa ha una nemica giurata; batterla vale un trofeo (non cambia i punti) ---------- */
const RIVALI = [["a05", "a09", "Il ghiaccio contro il vulcano"], ["a01", "a21", "Il fuoco contro il mostro marino"], ["a02", "a10", "Il fulmine contro il muro d'acciaio"],
  ["a03", "a23", "Il demone contro la fenice"], ["a04", "a24", "Il drago contro il campione leggendario"], ["a06", "a26", "Il tornado contro il titano"],
  ["a07", "a12", "La pozione contro la strega"], ["a08", "a16", "L'ombra contro il fantasma"], ["a11", "a22", "Il re del tavolo contro la bomba"],
  ["a13", "a15", "Il samurai contro il ninja"], ["a14", "a19", "Il falco contro il vento"], ["a17", "a20", "Il negromante contro il vampiro"], ["a18", "a25", "Le rune contro il ciclone"]];
const nemica = a => { const r = RIVALI.find(x => x[0] === a || x[1] === a); return r ? { a: r[0] === a ? r[1] : r[0], motto: r[2] } : null; };
const mossaDi = id => { const p = S.data.players[id]; return p && p.avatar && window.AVATARS && AVATARS[p.avatar] ? { k: p.avatar, n: AVATARS[p.avatar].n } : null; };
// la vittoria è contro la propria nemica giurata?
const vittoriaRivale = m => { const W = m.winner === m.p1 ? (m.doppio ? [m.p1, m.a2] : [m.p1]) : (m.doppio ? [m.p2, m.b2] : [m.p2]), L = gioc(m).filter(x => !W.includes(x));
  return W.filter(w => { const mw = mossaDi(w), n = mw && nemica(mw.k); return n && L.some(l => (mossaDi(l) || {}).k === n.a); }); };

/* ---------- livelli: esperienza = 10 punti per ogni partita giocata, 30 se vinta (solo partite confermate) ---------- */
const LIVELLI = [[0, "Garzone della Taverna", "🍺"], [50, "Scudiero del Bastione", "🗡️"], [120, "Mercenario Senza Pietà", "🪓"],
  [220, "Cacciatore di Troll", "👹"], [360, "Evocatore di Spettri", "💀"], [540, "Arcimago delle Tempeste", "🔮"],
  [780, "Cavaliere Nero della Rocca", "🏰"], [1100, "Domatore di Draghi", "🐉"], [1500, "Re dei Mille Regni", "👑"]];
function livello(id) {
  const p = S.data.players[id] || { w: 0, l: 0, dw: 0, dl: 0 }, xp = (S.data.xp || {})[id] || 0;
  let n = 0; while (n + 1 < LIVELLI.length && xp >= LIVELLI[n + 1][0]) n++;
  const da = LIVELLI[n][0], a = LIVELLI[n + 1] ? LIVELLI[n + 1][0] : null;
  return { n: n + 1, nome: LIVELLI[n][1], ico: LIVELLI[n][2], xp, prossimo: LIVELLI[n + 1] ? LIVELLI[n + 1][1] : null, manca: a ? a - xp : 0, perc: a ? Math.round((xp - da) / (a - da) * 100) : 100 };
}
const lvBadge = id => { const L = livello(id); return `<span class="lv t${L.n <= 3 ? 1 : L.n <= 6 ? 2 : 3}">Lv ${L.n}</span>`; };

/* ---------- bonus per chi vince tanto: serie, esperienza extra, taglie, imprese, campione del mese ----------
   le serie contano tutte le partite confermate (singolo e doppio) in ordine di tempo; la classifica dà solo +2 a 5 vittorie di fila e +5 a 10 (in singolo) */
const SERIE = [[8, "🐉", "Leggenda vivente"], [5, "⚡", "Inarrestabile"], [3, "🔥", "In fiamme"]];
const IMPRESE = [["prima", "🥇", "Prima vittoria", "Vinci la tua prima partita"], ["v10", "🔟", "10 vittorie", "Vinci 10 partite"], ["v50", "🎖️", "50 vittorie", "Vinci 50 partite"],
  ["v100", "💯", "100 vittorie", "Vinci 100 partite"], ["v150", "🏆", "150 vittorie", "Vinci 150 partite"], ["v200", "👑", "200 vittorie", "Vinci 200 partite"], ["fiamme", "🔥", "In fiamme", "3 vittorie di fila"], ["inarr", "⚡", "Inarrestabile", "5 vittorie di fila"],
  ["leggenda", "🐉", "Leggenda vivente", "8 vittorie di fila"], ["giganti", "🗡️", "Ammazzagiganti", "Batti il n°1 della classifica"], ["cappotto", "🔨", "Cappotto dato", "Vinci un set lasciando all'avversario al massimo 2 punti (4 nei set a 21)"],
  ["rimonta", "🌋", "Rimonta epica", "Vinci dopo aver perso il primo set"], ["taglia", "🎯", "Cacciatore di taglie", "Ferma chi è in serie e incassa la taglia"], ["imbattuto", "🛡️", "Imbattuto del mese", "Un mese con almeno 3 vittorie e nessuna sconfitta"]];
IMPRESE.push(["torneo", "⚜️", "Vincitore di torneo", "Vinci una giostra (torneo)"]);
// la leggenda di ogni impresa, che si apre toccandola
const LEGGENDE = {
  prima: "Nessuno canta di chi non ha mai combattuto. Quella sera la pallina rimbalzò due volte dall'altra parte del tavolo, e nella taverna calò il silenzio. L'oste posò il boccale, il bardo intinse la penna: un nome nuovo entrava nel libro. Ogni leggenda ha una prima riga. Questa è la tua.",
  v10: "Dieci volte il tavolo ha tremato, dieci volte lo stesso nome è risuonato fino alle stalle. I garzoni hanno smesso di scommettere contro, e il fabbro ha inciso dieci tacche sul manico della racchetta. Alla decima si è fermato, ha guardato il legno rimasto e ha sospirato: servirà un manico più lungo.",
  v50: "Cinquanta battaglie vinte lasciano il segno: sul tavolo, consumato agli angoli, e negli occhi di chi sta dall'altra parte. Il vecchio capitano della guardia si è tolto la medaglia dal petto e l'ha appoggiata accanto alla rete. «Io l'ho avuta per molto meno», ha detto. E se n'è andato senza voltarsi.",
  v100: "Alla centesima vittoria le campane suonarono da sole. C'è chi parla del vento e chi giura di aver visto la pallina brillare come una stella caduta. I monaci cercarono nelle cronache un'altra mano capace di tanto: trovarono solo pagine bianche. Così ne scrissero una nuova, con l'inchiostro d'oro.",
  v150: "Centocinquanta avversari hanno stretto quella mano, e a molti tremava ancora. Ormai le sfide non si lanciano più: si chiedono, con il cappello tra le dita. Nella sala grande hanno alzato una coppa così pesante che servono due scudieri per spostarla. Nessuno ci prova: tutti sanno di chi è.",
  v200: "Duecento vittorie. I re regnano per diritto di sangue, questa corona è stata presa un punto alla volta. Il giorno dell'incoronazione il trono rimase vuoto: chi doveva sedersi era al tavolo, a giocarne un'altra. Perché chi arriva fin qui ha capito il segreto: il regno è lungo due metri e settantaquattro.",
  fiamme: "La prima vittoria scaldò il legno. La seconda fece fumare la gomma. Alla terza la racchetta prese fuoco, e nessuno trovò il coraggio di spegnerla. Da quella notte, quando tre nomi cadono uno dopo l'altro, i vecchi della taverna spostano le sedie: sanno che le scintille arrivano lontano.",
  inarr: "Hanno provato con le mura, con gli incantesimi, persino con una pallina truccata. Niente. Cinque sfidanti si sono messi in mezzo e cinque sono finiti a raccogliere palline sotto le panche. Un fulmine non si ferma: al massimo ci si sposta. E anche in quel caso, conviene farlo in fretta.",
  leggenda: "Otto vittorie, una dopo l'altra, e il drago che dormiva sotto la taverna aprì un occhio. Salì le scale, guardò il tavolo, guardò chi impugnava la racchetta. Poi chinò la testa. I draghi si inchinano una volta sola nella vita, e i bardi ancora litigano su come raccontarlo.",
  giganti: "Stava in cima alla classifica come un gigante sulla montagna, e la sua ombra copriva l'intera gilda. Tutti ci giravano intorno. Una sola persona salì, con una racchetta in mano e nessuna paura. Il tonfo si sentì fino al villaggio vicino. La montagna è ancora lì: il gigante, un po' meno alto.",
  cappotto: "Fuori era una notte mite, ma dall'altra parte del tavolo scese l'inverno. Un punto, forse due, poi più niente: solo neve e silenzio. Il sarto della gilda prese le misure senza dire una parola e cucì il cappotto più pesante che avesse mai fatto. Lo consegnò in fretta: c'era qualcuno che tremava.",
  rimonta: "Il primo set era perduto e in taverna stavano già spegnendo le candele. «È finita», disse l'oste. Ma sotto la cenere qualcosa si mosse. Un colpo, poi un altro, e la montagna esplose. Quando tornò la luce il tavolo fumava, e chi aveva già festeggiato fissava il fondo del bicchiere.",
  taglia: "Il manifesto era appeso alla porta da giorni: ricercato, imbattuto, pericoloso. In molti lo leggevano, pochi si facevano avanti. Finché qualcuno lo strappò dal chiodo, lo piegò in tasca e chiese solo: «Dove si gioca?». Al tramonto la serie era spezzata, e la ricompensa tintinnava sul bancone.",
  imbattuto: "Una luna intera, da falce a falce, e nemmeno una crepa sullo scudo. Lo hanno colpito d'effetto, di taglio, di forza e di fortuna: ha retto sempre. Alla fine del mese gli araldi cercarono sconfitte da annunciare, frugarono in ogni pergamena e tornarono a mani vuote. Per una volta, bastò il silenzio.",
  torneo: "Squillarono le trombe, si alzarono gli stendardi e il tabellone si riempì di nomi. Poi, turno dopo turno, i nomi cominciarono a sparire. All'ultimo rimbalzo ne restava uno solo, e la folla lo gridò finché le travi scricchiolarono. Le giostre finiscono, la polvere si posa. Quel nome resta.",
};
// imprese conquistate ma non ancora archiviate da me: il Blasone le annuncia finché non le chiudo
function impreseNuove() {
  const D = S.data, io = D.members.find(m => m.user_id === uid()), viste = (io && io.imprese_viste) || [], im = (D.serie.imp || {})[uid()] || {};
  return IMPRESE.filter(x => im[x[0]] && !viste.includes(x[0]));
}
async function archiviaImprese(chiavi) {
  try { await rpc("pp_imprese_archivia", { g: S.data.group.id, chiavi });
    const io = S.data.members.find(m => m.user_id === uid()); if (io) io.imprese_viste = [...new Set([...(io.imprese_viste || []), ...chiavi])];   // subito a schermo, senza ricaricare
    toast(chiavi.length > 1 ? "Imprese archiviate" : "Impresa archiviata"); draw(); }
  catch (e) { toast(e.message); }
}
const grigliaImprese = id => { const im = (S.data.serie.imp || {})[id] || {};
  return `<div class="imprese">${IMPRESE.map(([k, e, t, d]) => { const mv = Object.entries(window.AVATAR_SPECIALI || {}).find(([, v]) => v === k);
    return `<button type="button" class="impresa${im[k] ? " on" : ""}" data-imp="${k}|${id}"><span>${e}</span><b>${esc(t)}</b><small>${esc(d)}</small>${mv && window.AVATARS[mv[0]] ? `<em>✨ sblocca ${esc(AVATARS[mv[0]].n)}</em>` : ""}${sfondoDi(k) ? `<em>🖼️ sfondo ${sfondoDi(k)[1]}</em>` : ""}</button>`; }).join("")}</div>`; };
// scheda di un'impresa: leggenda, come si ottiene, quando è stata conquistata, cosa sblocca e chi l'ha già fatta
function schedaImpresa(k, id) {
  const D = S.data, I = IMPRESE.find(x => x[0] === k); if (!I) return;
  const [, e, t, d] = I, Sr = D.serie, mio = id === uid(), q = (Sr.imp[id] || {})[k], mv = Object.entries(window.AVATAR_SPECIALI || {}).find(([, v]) => v === k);
  const meta = { prima: 1, v10: 10, v50: 50, v100: 100, v150: 150, v200: 200 }[k], serieN = { fiamme: 3, inarr: 5, leggenda: 8 }[k];
  const data = g => new Date(String(g).slice(0, 10) + "T12:00").toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
  let quando = "";
  if (q && q.mese) quando = "Mese da imbattuto: " + new Date(q.mese + "-15T12:00").toLocaleDateString("it-IT", { month: "long", year: "numeric" });
  else if (q && q.giostra) quando = `Alla giostra «${esc(q.giostra)}»`;
  else if (q && q.played_on) quando = `${/^(8|11) /.test(data(q.played_on)) ? "L'" : "Il "}${data(q.played_on)}, contro ${perdenti(q).map(x => esc(D.name(x))).join(" e ")}`;
  const v = meta ? Sr.wins[id] || 0 : serieN ? Sr.best[id] || 0 : null, tot = meta || serieN;
  const chi = D.members.filter(m => m.status === "approved" && (Sr.imp[m.user_id] || {})[k]), nuova = mio && impreseNuove().some(x => x[0] === k);
  const ov = document.createElement("div"); ov.className = "foglio-ov";
  ov.innerHTML = `<div class="foglio imp-sch${q ? " on" : ""}" role="dialog" aria-label="${esc(t)}"><div class="is-med"><span>${e}</span></div><h3>${esc(t)}</h3>
    <div class="is-st">${q ? `🏅 ${mio ? "Conquistata" : `Conquistata da ${esc(D.name(id))}`}` : `🔒 ${mio ? "Ancora da conquistare" : `${esc(D.name(id))} deve ancora conquistarla`}`}</div>
    <div class="is-leg"><span>📖 La leggenda</span><p>${esc(LEGGENDE[k] || "")}</p></div>
    <div class="is-r"><span>Come si ottiene</span><b>${esc(d)}</b></div>
    ${quando ? `<div class="is-r"><span>Quando</span><b>${quando}</b></div>` : ""}
    ${!q && tot ? `<div class="is-r"><span>${meta ? "Vittorie" : "Serie migliore"}</span><b>${v} su ${tot}</b></div><div class="bar"><i style="width:${Math.min(100, Math.round(v * 100 / tot))}%"></i></div>` : ""}
    ${mv && window.AVATARS && AVATARS[mv[0]] ? `<div class="is-r"><span>✨ Sblocca la mossa</span><b>${esc(AVATARS[mv[0]].n)}</b></div>` : ""}
    ${sfondoDi(k) ? `<div class="is-r"><span>🖼️ Sblocca lo sfondo</span><b>${sfondoDi(k)[1]}</b></div>` : ""}
    <div class="is-r"><span>Chi ce l'ha</span><b>${chi.length ? chi.map(m => esc(m.display_name)).join(", ") : "Ancora nessuno"}</b></div>
    ${mio && q && sfondoDi(k) && document.documentElement.getAttribute("data-sfondo") !== sfondoDi(k)[0] ? `<button class="btn wide" data-usasf>🖼️ Metti lo sfondo ${sfondoDi(k)[1]}</button>` : ""}
    <button class="btn pri wide" data-x>${nuova ? "📜 Chiudi e archivia" : "Chiudi"}</button></div>`;
  const chiudi = () => { ov.classList.add("via"); setTimeout(() => ov.remove(), 180); };
  ov.onclick = ev => { if (ev.target === ov) chiudi(); }; ov.querySelector("[data-x]").onclick = () => { chiudi(); if (nuova) archiviaImprese([k]); };
  const us = ov.querySelector("[data-usasf]"); if (us) us.onclick = () => { us.remove(); scegliSfondo(sfondoDi(k)[0]); toast(`Sfondo ${sfondoDi(k)[1]} attivo`); };
  document.body.appendChild(ov);
}
const taglia = n => n >= 3 ? Math.min(10 * (n - 2), 50) : 0;   // esperienza in palio per chi ferma una serie di n vittorie
function serie(D) {
  const cur = {}, best = {}, xpExtra = {}, imp = {}, wins = {}, taglie = {}, mesi = {}, elo = {}, inc = {}; let anno = 0;
  const add = (o, id, n) => o[id] = (o[id] || 0) + n, ok = (id, k, q) => { const o = imp[id] = imp[id] || {}; if (!o[k]) o[k] = q || true; };
  D.tutte.filter(m => m.status === "confirmed").forEach(m => {
    const W = vincitori(m), L = perdenti(m), mese = String(m.played_on).slice(0, 7);
    // taglia: chi ferma una serie di 3 o più incassa esperienza
    const t = Math.max(...L.map(id => taglia(cur[id] || 0))); if (t) { W.forEach(id => { add(xpExtra, id, t / W.length); ok(id, "taglia", m); add(taglie, id, 1); }); inc[m.id] = t; }
    // ammazzagiganti: in singolo, battere chi in quel momento è primo nella classifica della stagione
    if (!m.doppio) { const a = annoDi(m.played_on); if (a !== anno) { anno = a; for (const k in elo) delete elo[k]; }
      const lead = Object.entries(elo).sort((x, y) => y[1] - x[1])[0]; if (lead && lead[0] === L[0] && (elo[L[0]] || 1000) > (elo[W[0]] || 1000)) ok(W[0], "giganti", m);
      const ea = 1 / (1 + Math.pow(10, ((elo[L[0]] || 1000) - (elo[W[0]] || 1000)) / 400)), d = Math.round(kElo(m) * (1 - ea)); elo[W[0]] = (elo[W[0]] || 1000) + d; elo[L[0]] = (elo[L[0]] || 1000) - d; }
    W.forEach(id => { cur[id] = (cur[id] || 0) + 1; best[id] = Math.max(best[id] || 0, cur[id]); add(wins, id, 1);
      if (cur[id] >= 3) add(xpExtra, id, Math.min(5 * (cur[id] - 2), 15));   // esperienza extra dalla 3ª vittoria di fila
      const mm = (mesi[id] = mesi[id] || {})[mese] = (mesi[id][mese] || [0, 0]); mm[0]++;
      if (cappotto(m)) ok(id, "cappotto", m); const sw = setW(m); if (sw.length >= 3 && sw[0][0] < sw[0][1]) ok(id, "rimonta", m);
      const w = wins[id], b = cur[id], v = { 1: "prima", 10: "v10", 50: "v50", 100: "v100", 150: "v150", 200: "v200" }[w], f = { 3: "fiamme", 5: "inarr", 8: "leggenda" }[b]; if (v) ok(id, v, m); if (f) ok(id, f, m); });
    L.forEach(id => { cur[id] = 0; const mm = (mesi[id] = mesi[id] || {})[mese] = (mesi[id][mese] || [0, 0]); mm[1]++; });
  });
  // vincitore di torneo: basta averne vinto uno, in qualsiasi anno
  (D.tournaments || []).filter(t => t.status !== "iscrizioni").forEach(t => { const c = tourState(t, D.matches).champion; if (c) ok(c, "torneo", { giostra: t.name }); });
  const meseOra = new Date().toISOString().slice(0, 7);
  Object.entries(mesi).forEach(([id, ms]) => Object.entries(ms).forEach(([k, [w, l]]) => { if (k < meseOra && w >= 3 && !l) ok(id, "imbattuto", { mese: k }); }));
  // campione del mese: più vittorie nel mese scorso (almeno 2, senza pari merito)
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); const scorso = d.toISOString().slice(0, 7);
  const cl = Object.entries(mesi).map(([id, ms]) => [id, (ms[scorso] || [0])[0]]).filter(x => x[1] >= 2).sort((a, b) => b[1] - a[1]);
  const campione = cl.length && (cl.length === 1 || cl[0][1] > cl[1][1]) ? cl[0][0] : null;
  return { cur, best, wins, xpExtra, imp, taglie, inc, campione, scorso };
}
const segnoSerie = id => { const n = (S.data.serie.cur || {})[id] || 0; return SERIE.find(([k]) => n >= k) || null; };


/* ---------- regolamento completo del punteggio (Gilda › Regolamento): i numeri vengono dalle stesse regole del calcolo ---------- */
function regolamento() {
  const C = (tit, corpo) => `<div class="card regole"><h3>${tit}</h3>${corpo}</div>`;
  const tab = (th, righe) => `<table class="g-tab"><tr>${th.map(x => `<th>${x}</th>`).join("")}</tr>${righe.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join("")}</tr>`).join("")}</table>`;
  const xpS = (v, p) => Math.round((v ? 30 : 10) * p / 3), xpD = (v, p) => Math.round((v ? 15 : 5) * p / 3);
  const spec = Object.entries(window.AVATAR_SPECIALI || {}).map(([a, k]) => { const i = IMPRESE.find(x => x[0] === k); return i && AVATARS[a] ? [`${i[1]} ${i[2]}`, `✦ ${esc(AVATARS[a].n)}`] : null; }).filter(Boolean);
  return C("🏓 1. Set e partite", `<ul>
      <li>Il set si gioca a <b>21 punti</b>. Se si arriva <b>20-20</b> si va ai vantaggi: vince chi va avanti di <b>2</b> (22-20, 25-23…).</li>
      <li>Prima della partita, o alla creazione del torneo, si può scegliere il set a <b>11 punti</b>: stesse regole, vantaggi dal <b>10-10</b>.</li>
      <li>Si gioca <b>al meglio di 1 set</b> o <b>al meglio di 3 set</b> (vince chi ne prende 2: dopo un 2-0 il terzo non si gioca).</li>
      <li>Si può anche segnare <b>solo chi ha vinto</b>, senza punteggi: conta come una partita da 1 set.</li></ul>`)
    + C("✅ 2. Quando una partita conta", `<ul>
      <li>Una partita conta <b>subito</b>, appena viene salvata. Non serve confermarla.</li>
      <li>Se il punteggio è sbagliato, chi ha giocato può <b>contestarlo</b> e scrivere quello giusto. La partita esce dalla classifica finché il punteggio <b>non lo confermano tutti i giocatori</b>.</li>
      <li>Se la partita <b>non si è mai giocata</b>, si contesta allo stesso modo: la elimina un altro giocatore o l'annulla l'amministratore.</li>
      <li>Chi ha inserito la partita può correggerla o eliminarla da solo entro <b>24 ore</b>.</li>
      <li>Le partite giocate <b>più di 7 giorni fa</b> contano quando le approva un amministratore.</li>
      <li>Anche le partite dei <b>tornei</b> contano subito: per cambiarle si propone una <b>correzione</b>, che vale quando la confermano i giocatori.</li></ul>`)
    + C("🏆 3. Classifica della stagione", `<p>Si entra in classifica con la <b>prima partita in singolo</b> della stagione: fino ad allora si è <b>fuori classifica</b>. Tutti partono da <b>1000 punti</b> e la classifica <b>riparte da capo ogni anno</b> (il 1° gennaio). A ogni partita il vincitore prende punti e il perdente perde gli stessi punti.</p>
      ${tab(["", "1 set", "3 set"], [["Punti in palio", "20", "<b>30</b>"], ["Contro uno alla pari", "+10 / −10", "+15 / −15"]])}
      <ul><li>Batti uno <b>più forte</b> di te: prendi più della metà dei punti in palio, tanto di più quanto più è forte. Batti uno <b>più debole</b>: ne prendi meno.</li>
      <li>Perdi contro uno più forte: perdi poco. Perdi contro uno più debole: perdi tanto.</li>
      <li>Le partite dei tornei contano in classifica come le altre.</li>
      <li><b>Premio torneo</b>: podio di una giostra 🥇 <b>+${PREMIO_TORNEO}</b>, 🥈 <b>+${PREMIO_SECONDO}</b>, 🥉 <b>+${PREMIO_TERZO}</b>.</li>
      <li><b>Bonus serie</b> (solo singolo): <b>+2</b> alla 5ª vittoria di fila, <b>+5</b> alla 10ª.</li>
      <li>A pari punti passa avanti chi ha più vittorie meno sconfitte.</li></ul>`)
    + C("👥 4. Classifica del doppio", `<ul><li>È una classifica a parte: anche qui si parte da <b>1000</b> e si riparte ogni anno.</li>
      <li>Ogni coppia vale la <b>media</b> dei punti dei due compagni; i compagni vincono o perdono <b>gli stessi punti</b>.</li>
      <li>Punti in palio come nel singolo: 20 da 1 set, 30 da 3 set.</li></ul>`)
    + C("⚜️ 5. Tornei (giostre)", `<ul>
      <li><b>Girone all'italiana</b>: tutti contro tutti. Ordine: vittorie, poi differenza set, poi differenza punti.</li>
      <li><b>Eliminazione diretta</b>: tabellone fatto all'avvio in base alla classifica, i più forti si incontrano il più tardi possibile.</li>
      <li>Una partita è finita quando qualcuno ha vinto i set necessari, con ogni set completo. Il torneo si chiude solo quando sono finite <b>tutte</b> le partite.</li>
      <li>Quando il torneo viene concluso, il podio prende punti in classifica: 🥇 <b>+${PREMIO_TORNEO}</b>, 🥈 <b>+${PREMIO_SECONDO}</b>, 🥉 <b>+${PREMIO_TERZO}</b> (nell'eliminazione diretta i due semifinalisti sconfitti sono terzi a pari merito: +${PREMIO_TERZO} a testa).</li>
      <li>Il vincitore conquista anche l'impresa ⚜️ <b>Vincitore di torneo</b>.</li>
      <li>💰 <b>Premio in denaro</b> (facoltativo): chi crea il torneo può mettere una quota da <b>1 a 5 €</b>, uguale per tutti e visibile prima di accettare. Tutte le quote vanno ai primi tre: il terzo <b>riprende la sua quota</b> (nell'eliminazione diretta la riprendono tutti e due i terzi), al secondo va <b>un terzo</b> del resto, al primo <b>tutto il rimanente</b>. Serve un minimo di ${minPremio("girone")} giocatori nel girone e ${minPremio("eliminazione")} nell'eliminazione. L'app fa solo i conti: i soldi non passano da qui.</li></ul>
      <h4 class="dsub">Esempi con quota da 5 €</h4>${tab(["Giocatori", "🥇", "🥈", "🥉"], [[4, "girone"], [6, "girone"], [8, "eliminazione"]].map(([n, k]) => { const M = montepremi(5, n, k); return [`${n} · ${k === "girone" ? "girone" : "eliminazione"}`, `${M.primo} €`, `${M.secondo} €`, `${M.terzo} €${M.terzi > 1 ? " ×2" : ""}`]; }))}`)
    + C("✨ 6. Esperienza e livelli", `<p>L'esperienza fa salire di livello e <b>non si azzera mai</b>: contano tutte le partite di sempre.</p>
      ${tab(["", "Vinta", "Persa"], [["Singolo · 3 set", `<b>${xpS(1, 3)}</b>`, xpS(0, 3)], ["Singolo · 1 set", xpS(1, 2), xpS(0, 2)], ["Doppio · 3 set", xpD(1, 3), xpD(0, 3)], ["Doppio · 1 set", xpD(1, 2), xpD(0, 2)]])}
      <h4 class="dsub">Esperienza extra</h4><ul>
      <li><b>Serie vincente</b> (singolo e doppio): +5 alla 3ª vittoria di fila, +10 alla 4ª, <b>+15</b> dalla 5ª in poi.</li>
      <li><b>Taglia</b>: chi è in serie da 3 o più vittorie ha una taglia sulla testa. Chi lo ferma incassa 10 esperienza per una serie di 3, 20 per 4, e così via fino a <b>50</b>. Nel doppio la taglia si divide tra i due vincitori.</li></ul>
      <h4 class="dsub">Livelli</h4>${tab(["Livello", "Da"], LIVELLI.map(([xp, n, ic], i) => [`${i + 1}. ${ic} ${n}`, `${xp}`]))}`)
    + C("🏅 7. Imprese", `<p>Le imprese si conquistano una volta e <b>restano per sempre</b>. Non danno punti in classifica.</p>
      <div class="reg-imp">${IMPRESE.map(([, e, t, d]) => `<div><span>${e}</span><p><b>${t}</b><small>${d}</small></p></div>`).join("")}</div>
      ${spec.length ? `<h4 class="dsub">Mosse speciali sbloccate dalle imprese</h4>${tab(["Impresa", "Mossa"], spec)}` : ""}
      <h4 class="dsub">Sfondi sbloccati dalle imprese</h4>${tab(["Impresa", "Sfondo"], SFONDI.filter(x => x[2]).map(x => { const i = IMPRESE.find(y => y[0] === x[2]); return [`${i[1]} ${i[2]}`, `🖼️ ${x[1]}`]; }))}`)
    + C("🎭 8. Segni, trofei e premi scherzosi", `<ul>
      <li>🔥 In fiamme (3 di fila), ⚡ Inarrestabile (5), 🐉 Leggenda vivente (8): segni accanto al nome finché dura la serie.</li>
      <li>👑 <b>Campione del mese</b>: chi ha vinto più partite il mese scorso (almeno 2, senza pari merito).</li>
      <li>⚔️ <b>Rivalità</b>: ogni mossa ha una nemica giurata. Batterla vale un <b>trofeo</b>, ma non cambia i punti.</li>
      <li>Premi della settimana (🥄 Cucchiaio di legno, 🧱 Muro di gomma, 🎭 Re del dramma, 🐢 Bradipo del tavolo) e segni come 🔨/🧥 cappotto, 🗿 pietrificato (3 sconfitte di fila) e 🥣 mendicante (sotto i 900 punti) sono <b>solo beffe</b>: non tolgono niente. Chi ha scelto «No, grazie» nelle beffe non li riceve.</li></ul>`);
}

/* ---------- Blasone: la bacheca personale con tutte le statistiche ---------- */
const sezCron = () => `<div class="seg" id="c-sez" style="margin:0 14px 10px"><button data-s="classifica" class="${S.tab === "classifica" ? "on" : ""}">🏆 Classifica</button><button data-s="partite" class="${S.tab === "partite" && S.sub !== "diario" ? "on" : ""}">📜 Partite</button><button data-s="diario" class="${S.tab === "partite" && S.sub === "diario" ? "on" : ""}">📰 Diario</button></div>`;
// la leggenda della mossa scelta (per tutti, nel Blasone e nella scheda di ogni giocatore)
const bioMossa = id => { const mv = mossaDi(id), b = mv && (window.AVATAR_BIO || {})[mv.k]; if (!b) return "";
  return `<div class="card bio"><h3>📖 La leggenda di ✦ ${esc(mv.n)}</h3><p>${esc(b)}</p>${(window.AVATAR_SPECIALI || {})[mv.k] ? `<p class="hint" style="margin:6px 0 0">✨ Mossa speciale, sbloccata con un'impresa.</p>` : ""}</div>`; };
const GIORNI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
function viewDash(top) {
  const D = S.data, me = uid(), g = S.g;
  // piazzamenti nelle stagioni passate (calcolati prima: ricalcolare la stagione cambia i dati)
  const arch = stagioniPassate(D).map(a => { const r = stagione(a), i = r.ranking.findIndex(x => x.id === me); return i < 0 ? null : { a, pos: i + 1, tot: r.ranking.length, elo: r.ranking[i].elo }; }).filter(Boolean);
  const P = D.players, p = P[me]; if (!p) return top("Il tuo Blasone", g.name) + `<div class="card"><p class="empty">Non fai ancora parte del gruppo.</p></div>`;
  const L = livello(me), mv = mossaDi(me), Sr = D.serie, PS = premiSettimana(), im = Sr.imp[me] || {};
  const mie = D.tutte.filter(m => m.status === "confirmed" && gioc(m).includes(me)), vinte = mie.filter(m => vincitori(m).includes(me)).length;
  const pct0 = (a, b) => b ? Math.round(a * 100 / b) + "%" : "—", ord = n => n + "°";
  // contatori di sempre
  const c = { capD: 0, capP: 0, rim: 0, rimS: 0, tirV: 0, tirP: 0, disD: 0, disS: 0, pf: 0, ps: 0, sv: 0, sp: 0, s1: 0, s3: 0 }, contro = {}, comp = {}, gg = [0, 0, 0, 0, 0, 0, 0], mesi = {};
  mie.forEach(m => { const w = vincitori(m).includes(me), sw = setW(m), f = forza(m), noi = w ? vincitori(m) : perdenti(m), loro = w ? perdenti(m) : vincitori(m);
    if (cappotto(m)) w ? c.capD++ : c.capP++;
    if (sw.length >= 2 && sw[0][0] < sw[0][1]) w ? c.rim++ : c.rimS++;
    if (f === "tirata") w ? c.tirV++ : c.tirP++; if (f === "distruttiva") w ? c.disD++ : c.disS++;
    sw.forEach(([a, b]) => { const io = w ? a : b, lui = w ? b : a; c.pf += io; c.ps += lui; io > lui ? c.sv++ : c.sp++; });
    if (sw.length) peso(m) === 3 ? c.s3++ : c.s1++;
    if (!m.doppio) loro.forEach(o => { const x = contro[o] = contro[o] || [0, 0]; w ? x[0]++ : x[1]++; });
    else noi.filter(x => x !== me).forEach(o => { const x = comp[o] = comp[o] || [0, 0]; w ? x[0]++ : x[1]++; });
    gg[new Date(m.played_on + "T12:00").getDay()]++;
    const mk = String(m.played_on).slice(0, 7), mm = mesi[mk] = mesi[mk] || [0, 0]; w ? mm[0]++ : mm[1]++; });
  const max = (o, f, min = 1) => { const e = Object.entries(o).filter(x => f(x[1]) >= min).sort((a, b) => f(b[1]) - f(a[1])); return e[0] || null; };
  const nemesi = max(contro, x => x[1], 2), vittima = max(contro, x => x[0], 2), spesso = max(contro, x => x[0] + x[1]), socio = max(comp, x => x[0]);
  const meseTop = max(mesi, x => x[0]), gTop = gg.indexOf(Math.max(...gg));
  // tornei di sempre
  let tW = 0, tF = 0; D.tournaments.filter(t => t.status !== "iscrizioni").forEach(t => { const st = tourState(t); if (st.champion === me) tW++; else if (st.finalists && st.finalists.includes(me)) tF++; });
  const rk = D.ranking.filter(x => x.w + x.l), pos = rk.findIndex(x => x.id === me), dpos = D.doppioRank.findIndex(x => x.id === me), dp = D.doppioRank[dpos];
  const tile = (v, l, cls = "") => `<div class="dt ${cls}"><b>${v}</b><span>${l}</span></div>`;
  const kv = (l, v) => `<div class="kv"><span>${l}</span><b>${v}</b></div>`;
  const chi = e => e ? esc(D.name(e[0])) : "—";
  // grafico dei punti della stagione
  const hs = [1000].concat(p.hist || []), lo = Math.min(...hs, 1000) - 5, hi = Math.max(...hs, 1000) + 5, W = 300, H = 80;
  const xy = (v, i) => `${(i * W / Math.max(hs.length - 1, 1)).toFixed(1)},${(H - (v - lo) * H / (hi - lo)).toFixed(1)}`;
  const graf = hs.length > 2 ? `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><line x1="0" x2="${W}" y1="${H - (1000 - lo) * H / (hi - lo)}" y2="${H - (1000 - lo) * H / (hi - lo)}" class="base"/>
      <polyline points="${hs.map(xy).join(" ")} ${W},${H} 0,${H}" class="area"/><polyline points="${hs.map(xy).join(" ")}" class="line"/></svg>
      <div class="kv" style="margin-top:6px"><span>Minimo ${Math.min(...hs)} · massimo ${Math.max(...hs)}</span><b>${p.elo >= 1000 ? "+" : ""}${p.elo - 1000} dall'inizio</b></div>` : `<p class="empty">Il grafico compare dopo un paio di partite in singolo.</p>`;
  // prossime imprese
  const best = Sr.best[me] || 0, traguardi = [["prima", vinte, 1], ["v10", vinte, 10], ["v50", vinte, 50], ["v100", vinte, 100], ["v150", vinte, 150], ["v200", vinte, 200], ["fiamme", best, 3], ["inarr", best, 5], ["leggenda", best, 8]]
    .filter(([k]) => !im[k]).map(([k, v, t]) => ({ k, v, t, perc: Math.min(100, Math.round(v * 100 / t)) })).sort((a, b) => b.perc - a.perc).slice(0, 3);
  const impInfo = k => IMPRESE.find(x => x[0] === k), fatte = IMPRESE.filter(x => im[x[0]]), nuove = impreseNuove();
  const SP = window.AVATAR_SPECIALI || {}, sbl = Object.entries(SP).filter(([, k]) => im[k]).map(([a]) => a);
  // premi e marchi in corso
  const sg = segnoSerie(me), premi = PS.premi.filter(x => x.id === me), marchi = [];
  if (sg) marchi.push(`${sg[1]} ${esc(sg[2])}`); if (Sr.campione === me) marchi.push("👑 Campione del mese"); if (sfottoOk(me) && pietrificato(me)) marchi.push("🗿 Pietrificato");
  if (sfottoOk(me) && p.elo < 900 && p.w + p.l) marchi.push("🥣 Mendicante di punti");
  const forma = mie.slice(-10).map(m => vincitori(m).includes(me) ? "W" : "L");
  const nm = mv ? esc(mv.n) : "";
  // solo per lo sviluppatore, nella versione in sviluppo: a colpo d'occhio se c'è una versione da rilasciare
  const dv = S.dev || {}, daRil = VERSIONE > (dv.rilasciata || 0);
  const pill = dv.sviluppatore && (window.PP_BASE || "./") === "./" ? `<button class="dev-pill ${daRil ? "da" : "ok"}" data-devpill>${daRil ? `🛠️ v${VERSIONE} da rilasciare` : `✓ v${VERSIONE} rilasciata`}</button>` : "";
  let h = top(`Il Blasone di ${p.name}`, `${g.name} · stagione ${D.anno}`).replace('<div class="top">', '<div class="top">' + pill) +
    (nuove.length ? (([k, e, t, d]) => `<div class="card nuova-imp"><small>🎺 ${nuove.length > 1 ? `${nuove.length} nuove imprese` : "Nuova impresa"}</small>
      <div class="ni-r tap" data-imp="${k}|${me}"><div class="is-med"><span>${e}</span></div><div><b>${esc(t)}</b><em>${esc(d)}</em></div></div>
      <div class="g-nav"><button class="btn" data-archimp="${k}">Archivia</button><button class="btn pri" data-imp="${k}|${me}">Leggi la storia</button></div>
      ${nuove.length > 1 ? `<button type="button" class="ni-t" data-archimp="${nuove.map(x => x[0]).join(",")}">Archiviale tutte</button>` : ""}</div>`)(nuove[0]) : "") +
    `<div class="card vetrina"><div class="vt-av">${av(p, 116)}</div>
      ${nm ? `<div class="vt-mossa">✦ ${nm} ✦</div>` : ""}
      <div class="vt-nome">${esc(p.name)} ${(PS.icone[me] || []).join("")}</div>
      ${fuoriCl(p) ? `<div class="vt-fuori"><b>${FUORI}</b><span>Entri con la tua prima partita in singolo della stagione</span></div>` : ""}
      ${mv && (window.AVATAR_BIO || {})[mv.k] ? `<div class="vt-leg"><span>📖 La leggenda</span><p>${esc(AVATAR_BIO[mv.k])}</p></div>` : ""}
      <div class="vt-lv">${lvBadge(me)} ${L.ico} ${esc(L.nome)}</div>
      <div class="bar"><i style="width:${L.perc}%"></i></div><p class="hint" style="margin:6px 0 0">${Math.round(L.xp)} punti esperienza${L.prossimo ? ` · mancano ${Math.ceil(L.manca)} per «${esc(L.prossimo)}»` : " · livello massimo"}</p></div>` +
    (D.daFare ? `<button class="btn pri wide" data-vai="partite">${D.daFare === 1 ? "1 cosa da confermare" : D.daFare + " cose da confermare"} ›</button>` : "");
  if (!mie.length) return h + `<div class="card"><p class="empty">Ancora nessuna partita. Il tuo blasone si riempie a ogni duello!</p><button class="btn pri wide" data-vai="nuova" style="margin:6px 0 0">⚔️ Sfida qualcuno</button></div>`;
  // solo le statistiche che esistono davvero: niente righe a zero o vuote
  const T = (cond, v, l, cls) => cond ? tile(v, l, cls) : "", K = (cond, l, v) => cond ? kv(l, v) : "";
  const coppia = (a, b, la, lb) => [a ? `${a} ${la}` : "", b ? `${b} ${lb}` : ""].filter(Boolean).join(" · ");
  const card = (tit, corpo) => corpo.replace(/\s/g, "") ? `<div class="card"><h3>${tit}</h3>${corpo}</div>` : "";
  const sing = p.w + p.l, dopS = p.dw + p.dl;
  if (sing || dopS) h += card(`📅 Stagione ${D.anno}`, `<div class="dtiles">
      ${T(pos >= 0, ord(pos + 1) + `<small>/${rk.length}</small>`, "in classifica", pos === 0 ? "oro" : pos === 1 ? "arg" : pos === 2 ? "bro" : "")}
      ${T(sing, p.elo + (p.delta ? `<small class="${p.delta > 0 ? "up" : "dn"}">${p.delta > 0 ? "▲" : "▼"}${Math.abs(p.delta)}</small>` : ""), "punti")}
      ${T(sing, pct0(p.w, sing), `vinte · ${p.w}V ${p.l}P`)}
      ${T(!!dp, dp ? ord(dpos + 1) + `<small>/${D.doppioRank.length}</small>` : "", dp ? `doppio · ${dp.elo}` : "")}
      ${T(p.ns, pct0(p.sw, p.sw + p.sl), "set vinti")}${T(p.ns && p.pw + p.pl, pct0(p.pw, p.pw + p.pl), "punti vinti")}</div>
      ${hs.length > 2 ? `<h4 class="dsub">Andamento dei punti</h4>${graf}` : ""}
      ${forma.length ? `<div class="kv" style="margin-top:8px"><span>Forma</span><span class="form">${forma.map(f => `<span class="${f}">${f === "W" ? "V" : "P"}</span>`).join("")}</span></div>` : ""}`);
  h += card("🏰 Le tue gesta di sempre", `<div class="dtiles">
      ${T(1, mie.length, "partite")}${T(vinte, vinte, "vittorie")}${T(vinte, pct0(vinte, mie.length), "vinte")}${T(best >= 2, best, "serie migliore")}
      ${T(c.sv + c.sp, c.sv + "–" + c.sp, "set vinti–persi")}${T(c.pf + c.ps, c.pf + "–" + c.ps, "punti fatti–subiti")}</div>
      ${K(c.tirV + c.tirP, "⚔️ Partite tirate", coppia(c.tirV, c.tirP, c.tirV === 1 ? "vinta" : "vinte", c.tirP === 1 ? "persa" : "perse"))}
      ${K(c.disD + c.disS, "💥 Partite distruttive", coppia(c.disD, c.disS, c.disD === 1 ? "data" : "date", c.disS === 1 ? "subita" : "subite"))}
      ${K(c.capD + c.capP, "🔨 Cappotti", coppia(c.capD, c.capP, c.capD === 1 ? "dato" : "dati", c.capP === 1 ? "preso" : "presi"))}
      ${K(c.rim + c.rimS, "🌋 Rimonte", coppia(c.rim, c.rimS, c.rim === 1 ? "fatta" : "fatte", c.rimS === 1 ? "subita" : "subite"))}
      ${K(Sr.taglie[me], "🎯 Taglie incassate", Sr.taglie[me])}${K((D.trofei || {})[me], "🏆 Trofei rivalità", (D.trofei || {})[me])}
      ${K(tW || tF, "⚜️ Tornei", [tW ? `${tW} vint${tW === 1 ? "o" : "i"}` : "", tF ? `${tF} final${tF === 1 ? "e" : "i"}` : ""].filter(Boolean).join(" · "))}
      ${K(Math.round(Sr.xpExtra[me] || 0), "✨ Esperienza bonus", "+" + Math.round(Sr.xpExtra[me] || 0))}`);
  h += card("🗡️ Avversari e compagni", `${K(nemesi, "😈 La tua nemesi", nemesi ? `${chi(nemesi)} · ti ha battuto ${nemesi[1][1]} volte` : "")}
      ${K(vittima, "🍗 Vittima preferita", vittima ? `${chi(vittima)} · battuto ${vittima[1][0]} volte` : "")}
      ${K(spesso && spesso[1][0] + spesso[1][1] >= 2, "🤝 Avversario più sfidato", spesso ? `${chi(spesso)} · ${spesso[1][0]}–${spesso[1][1]}` : "")}
      ${K(socio, "🛡️ Compagno di doppio", socio ? `${chi(socio)} · ${socio[1][0]}V ${socio[1][1]}P` : "")}
      ${Object.keys(contro).length ? `<h4 class="dsub">Testa a testa in singolo</h4>${Object.entries(contro).sort((a, b) => (b[1][0] + b[1][1]) - (a[1][0] + a[1][1])).map(([o, [a, b]]) =>
        `<div class="row tap h2h" data-p="${o}">${av(P[o] || { name: D.name(o), color: "#888" }, 32)}<span class="n"><b>${esc(D.name(o))}</b><div class="bar"><i style="width:${pct(a, a + b)}%"></i></div></span><span class="pts">${a}–${b}</span></div>`).join("")}` : ""}`);
  h += card(`🏅 Archivio imprese <small style="color:var(--muted);font-weight:500">${fatte.length} di ${IMPRESE.length}</small>`, `
      ${S.tutteImp ? grigliaImprese(me) : fatte.length ? `<div class="dimp">${fatte.filter(x => !nuove.includes(x)).map(([k, e, t]) => `<button type="button" data-imp="${k}|${me}">${e}<small>${esc(t)}</small></button>`).join("")}</div>` : ""}
      <button type="button" class="btn sm" data-tutteimp style="display:block;margin:10px auto 0">${S.tutteImp ? "Mostra solo le mie" : `Mostra tutte e ${IMPRESE.length}`}</button>
      ${!S.tutteImp && traguardi.length ? `<h4 class="dsub">Le prossime</h4>${traguardi.map(x => { const [, e, t, d] = impInfo(x.k); return `<div class="tap" data-imp="${x.k}|${me}"><div class="kv"><span>${e} ${esc(t)}</span><b>${x.v} su ${x.t} ›</b></div><div class="bar"><i style="width:${x.perc}%"></i></div></div>`; }).join("")}` : ""}
      ${sbl.length ? `<h4 class="dsub">Mosse speciali sbloccate</h4><div class="dsp">${sbl.map(a => `<span><span class="av img" style="width:40px;height:40px">${AVATARS[a].svg}</span><small>${esc(AVATARS[a].n)}</small></span>`).join("")}</div>` : ""}`);
  h += card("🎖️ Premi e marchi", `${premi.map(x => kv(`${x.ico} ${esc(x.nome)}`, esc(x.perche))).join("")}${marchi.map(x => `<div class="kv"><span>${x}</span><b>in corso</b></div>`).join("")}
      ${K(taglia(Sr.cur[me] || 0), "💰 Taglia sulla tua testa", `${taglia(Sr.cur[me] || 0)} esperienza a chi ti ferma`)}`);
  h += card("🍺 Abitudini", `${K(gg[gTop] >= 2, "Giorno preferito", `${GIORNI[gTop]} · ${gg[gTop]} partite`)}
      ${K(meseTop && meseTop[1][0] >= 2, "Mese migliore", meseTop ? `${new Date(meseTop[0] + "-15").toLocaleDateString("it-IT", { month: "long", year: "numeric" })} · ${meseTop[1][0]} vinte` : "")}
      ${K(c.s1 && c.s3, "Partite da 1 set / 3 set", `${c.s1} / ${c.s3}`)}${K(dopS, "In doppio", `${p.dw}V ${p.dl}P quest'anno`)}`);
  if (arch.length) h += `<div class="card"><h3>📜 Stagioni passate</h3>${arch.map(x => kv(`Stagione ${x.a}`, `${x.pos <= 3 ? ["🥇", "🥈", "🥉"][x.pos - 1] + " " : ""}${ord(x.pos)} su ${x.tot} · ${x.elo} punti`)).join("")}</div>`;
  h += sfottoScheda(me) + `<div class="card"><h3>Le tue ultime partite</h3>${mie.slice(-5).reverse().map(m => matchRow(m, "", true)).join("")}</div>`;
  return h;
}
/* ---------- podio della classifica: i primi tre (con almeno una partita) stanno sopra, gli altri nell'elenco ---------- */
// fuori classifica: chi in questa stagione non ha ancora una partita valida in singolo
const fuoriCl = p => !(p.w + p.l);
const FUORI = "⏳ Fuori classifica";
const nPodio = R => { let n = 0; while (n < 3 && R[n] && R[n].w + R[n].l) n++; return n; };
function podioClassifica(R) {
  const n = nPodio(R); if (!n) return "";
  const col = (i, ico) => { const p = R[i]; if (!p) return `<div class="pd pd${i + 1}"></div>`;
    return `<div class="pd pd${i + 1} tap" data-p="${p.id}"><div class="pd-ico">${ico}</div><div class="pd-av">${av(p, i ? 46 : 60)}</div>
      <div class="pd-n">${esc(p.name)}</div><div class="pd-l">${lvBadge(p.id)}</div>
      <div class="pd-b"><b>${p.elo}</b>${p.delta ? `<small class="${p.delta > 0 ? "up" : "dn"}">${p.delta > 0 ? "▲" : "▼"} ${Math.abs(p.delta)}</small>` : ""}<em>${p.w}V · ${p.l}P</em></div></div>`; };
  return `<div class="card podio-c"><div class="podio-t">${col(1, "🥈")}${col(0, "👑")}${col(2, "🥉")}</div></div>`;
}

/* ---------- torneo finito: il campione, la cronaca della finale e il podio ---------- */
function festaTorneo(t, st) {
  const D = S.data, P = D.players, c = st.champion, nm = id => esc(D.name(id)), tn = `«${esc(t.name)}»`;
  const pp = id => P[id] || { name: D.name(id), color: "#888" }, mv = mossaDi(c);
  const { oro, arg, bro } = podioTorneo(t, st); let cr = "";
  if (t.kind === "girone") {
    const r = st.rows;
    const w = r[0].w, g = r[0].g;
    cr = w === g ? `${nm(c)} attraversa il girone di ${tn} senza perdere un duello: ${w} vittorie su ${g}. Nessuno ha saputo fermarlo.`
      : `${nm(c)} domina il girone di ${tn} con ${w} vittorie su ${g} duelli e si prende il trofeo.`;
  } else {
    const R = st.rounds, fin = R[R.length - 1][0], L = arg[0];
    const m = fin.match, sw = m ? m.sets.filter(([x, y]) => (x > y) === (m.winner === m.p1)).length : 0, ris = m ? `${sw}-${m.sets.length - sw}` : "";
    const frasi = [`Nella finale di ${tn}, ${nm(c)} batte ${nm(L)} ${ris}: il suo nome è inciso sullo scudo della gilda.`,
      `Ultimo duello, ultima lancia: ${nm(c)} disarciona ${nm(L)} ${ris} e alza il trofeo di ${tn}.`,
      `${nm(c)} conquista ${tn} piegando ${nm(L)} ${ris} in finale. I bardi ne canteranno a lungo.`];
    cr = frasi[sfottoOk(L) ? hashN(t.id, frasi.length) : 0];
  }
  const fatto = t.status === "concluso", pti = { 1: PREMIO_TORNEO, 2: PREMIO_SECONDO, 3: PREMIO_TERZO };
  const col = (ids, pos, ico) => `<div class="pd pd${pos}"><div class="pd-av">${ids.map(id => av(pp(id), pos === 1 ? 52 : 40)).join("")}</div>
    <div class="pd-n">${ids.map(nm).join("<br>") || "—"}</div><div class="pd-b">${ico}${fatto && ids.length ? `<small class="pd-pt">+${pti[pos]}</small>` : ""}</div></div>`;
  return `<div class="card campione-t"><div class="ct-tit">🏆 Campione della giostra</div><div class="ct-av">${av(pp(c), 88)}</div>
      <div class="ct-nome">${nm(c)}${c === uid() ? " (tu)" : ""}</div>${mv ? `<div class="ct-mossa">Vince con ✦ ${esc(mv.n)}</div>` : ""}
      ${fatto ? `<div class="ct-mossa">⚜️ +${PREMIO_TORNEO} punti in classifica</div>` : ""}
      <p class="ct-cron">📜 ${cr}</p></div>
    <div class="card"><h3>Podio</h3><div class="podio-t${bro.length ? "" : " due"}">${col(arg, 2, "🥈")}${col(oro, 1, "🥇")}${bro.length ? col(bro, 3, "🥉") : ""}</div></div>`;
}

/* ---------- beffe (soft): cronaca epica, reazioni, premi della settimana, cappotto ----------
   chi spegne «beffe su di me» non compare in cronache cattive, premi, cappotti né reazioni sulle sue sconfitte */
const sfottoOk = id => { const m = S.data.members.find(x => x.user_id === id); return !(m && m.no_sfotto); };
const hashN = (t, n) => { let h = 0; for (const c of String(t)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % n; };
const perdenti = m => m.winner === m.p1 ? (m.doppio ? [m.p2, m.b2] : [m.p2]) : (m.doppio ? [m.p1, m.a2] : [m.p1]);
const vincitori = m => m.winner === m.p1 ? (m.doppio ? [m.p1, m.a2] : [m.p1]) : (m.doppio ? [m.p2, m.b2] : [m.p2]);
const setW = m => m.sets.map(([x, y]) => m.winner === m.p1 ? [x, y] : [y, x]);   // i set visti da chi ha vinto
const cappotto = m => { if (!m.sets.length) return false; const pt = puntiDi(m); return setW(m).some(([w, l]) => w >= pt && l <= (pt === 21 ? 4 : 2)); };
// com'è andata guardando i punti: «tirata» se finisce sul filo (22-20, 11-9), «distruttiva» se il perdente fa meno di metà dei punti (21-10, 11-4)
function forza(m) {
  const sw = setW(m); if (!sw.length) return "";
  const pw = sw.reduce((a, [w]) => a + w, 0), pl = sw.reduce((a, [, l]) => a + l, 0), vinti = sw.filter(([w, l]) => w > l);
  if (pl * 2 <= pw) return "distruttiva";
  if (vinti.every(([w, l]) => w - l <= 2) || pl >= pw * .9) return "tirata";
  return "";
}
function cronacaDati(m) {
  const D = S.data, W = vincitori(m), L = perdenti(m), pl = m.doppio;
  const V = W.map(D.name).join(" e "), P = L.map(D.name).join(" e "), mo = mossaDi(W[0]), M = mo ? mo.n : "colpo segreto";
  const sw = setW(m), rimonta = sw.length >= 2 && sw[0][0] < sw[0][1], fz = forza(m), combattuta = sw.length >= 3 || sw.some(([w, l]) => w > puntiDi(m)),
    netta = sw.length && sw.every(([w, l]) => w - l >= 5);
  if (!L.every(sfottoOk)) return { k: "gentile", F: pl ? [`Vittoria di ${V}. Bella partita a tutti!`, `Partita giocata con lealtà: vincono ${V}, ${P} hanno dato battaglia.`, `Una bella sfida tra amici: questa volta tocca a ${V} festeggiare.`, `Stretta di mano a fine partita: vincono ${V}, alla prossima!`, `Vincono ${V} questa volta. Complimenti a tutti e quattro!`, `Bel duello: la spuntano ${V}. Alla prossima!`, `Onore a ${V} per la vittoria e a ${P} per la sfida.`]
    : [`Vittoria di ${V}. Bella partita a entrambi!`, `Partita giocata con lealtà: vince ${V}, ${P} ha dato battaglia.`, `Una bella sfida tra amici: questa volta tocca a ${V} festeggiare.`, `${V} porta a casa il duello. Grazie a ${P} per la bella partita.`, `Stretta di mano a fine partita: vince ${V}, alla prossima ${P}!`, `${V} vince questa volta. Complimenti a tutti e due!`, `Bel duello: la spunta ${V}. Alla prossima!`, `Onore a ${V} per la vittoria e a ${P} per la sfida.`, `${V} vince, ${P} combatte fino in fondo. Bravi!`] };
  const F = pl ? {
    cappotto: [`${P} sono usciti dal set senza un graffio… e senza un punto. Cappotto di ${V}.`, `Il tabellone di ${P} è rimasto quasi pulito come una pergamena nuova. Cappotto di ${V}.`, `${V} hanno servito il piatto intero: a ${P} neanche le briciole.`, `Cappotto d'autore: ${V} firmano, ${P} incassano.`, `${P} sono stati spazzati via come polvere dal pavimento della taverna. Un set da dimenticare!`, `${V} hanno servito a ${P} un cappotto fumante. Si consiglia una sciarpa.`],
    rival: [`Antica faida, nuovo capitolo: ${V} piegano la nemica di sempre. ${P} giurano vendetta.`, `La rivalità più antica della gilda si arricchisce di un capitolo: vincono ${V}.`, `Nemici giurati, un solo tavolo: oggi il regno è di ${V}.`, `${P} avevano giurato vendetta, ma la vendetta oggi ha cambiato strada.`, `La profezia si è compiuta: ${V} hanno abbattuto la nemica giurata. ${P} meditano vendetta.`],
    rimonta: [`Sembrava finita, poi ${V} si sono rialzati. ${P} non ci credono ancora.`, `Primo set a ${P}, poi la partita ha cambiato padrone: rimonta di ${V}!`, `${P} avevano già ordinato da bere per festeggiare. Hanno bevuto ${V}.`, `Mai cantare vittoria prima del tempo: ${V} lo insegnano a ${P}.`, `${P} pregustavano già la vittoria… poi ${V} hanno risvegliato il drago. Rimonta!`],
    distruttiva: [`${V} sono passati sopra ${P} come un carro da guerra.`, `Il villaggio di ${P} è stato messo a ferro e fuoco da ${V}.`, `Assedio, breccia, resa: ${V} hanno preso il castello di ${P} in tempo record.`, `Si cercano testimoni che abbiano visto ${P} fare un punto. Finora nessuno.`, `${V} hanno giocato col vento in poppa, ${P} con l'ancora calata.`, `Non è stata una partita, è stato un saccheggio: ${V} hanno raso al suolo ${P}.`, `${P} cercano ancora la pallina sotto il tavolo. ${V} non hanno avuto pietà.`],
    tirata: [`Un soffio, un niente: vincono ${V}, ${P} recriminano.`, `Il fato ha lanciato la moneta ed è caduta dalla parte di ${V}.`, `Due punti di distanza, mille battiti di cuore: vincono ${V}.`, `Sul filo della spada: un passo falso di ${P}, un colpo giusto di ${V}.`, `Ai vantaggi, dove si separano gli eroi dai mortali: vincono ${V}.`, `${P} vedevano già la vittoria, ${V} l'hanno presa per un soffio.`, `Finale al cardiopalma: ${V} vincono sul filo, ${P} a un soffio dall'impresa.`, `Due punti, solo due punti. ${V} esultano, ${P} maledicono la sorte.`],
    combattuta: [`Scambi infiniti, cuori in gola: alla fine alzano le braccia ${V}. Onore a ${P}.`, `Fino all'ultimo colpo: la spuntano ${V}, ma ${P} hanno fatto tremare le mura.`, `Le spade hanno incrociato mille volte. All'ultima, hanno prevalso ${V}. Onore a ${P}.`, `Duello da ballata: pari fino all'ultimo, poi la spuntano ${V}.`, `Nessuno voleva cedere: alla fine hanno ceduto ${P}, ma solo per un capello.`, `Battaglia di fuoco e acciaio: la gloria va a ${V}, l'onore anche a ${P}.`, `Battaglia epica: la spuntano ${V}, ma ${P} hanno venduto cara la pelle.`, `Sudore, sangue e racchette: vincono ${V}, ma ${P} meritano una pinta.`],
    netta: [`Nessuna storia: ${V} comandano dall'inizio alla fine, ${P} inseguono l'ombra.`, `${P} cercavano un varco, ${V} hanno chiuso tutte le porte del castello.`, `Partita a senso unico: tutte le strade portavano a ${V}.`, `${V} non hanno mai rischiato. ${P} non hanno mai sperato.`, `Il castello di ${P} è caduto senza troppa battaglia. Bandiera di ${V} sulla torre.`, `Dominio totale: ${V} dettano legge, ${P} prendono appunti.`, `${V} hanno passeggiato sul tavolo: per ${P} è stato solo un brutto sogno.`, `${P} hanno visto la pallina solo nei replay. Dominio di ${V}.`],
    normale: [`Le trombe suonano per ${V}: ${P} tornano alla locanda a testa bassa.`, `${V} piantano il loro stendardo sul tavolo. ${P} lo guardano da lontano.`, `${P} avevano un piano. ${V} avevano le racchette. Hanno vinto le racchette.`, `Gioco di squadra da manuale: vincono ${V}, ${P} litigano su chi doveva prenderla.`, `${V} brindano insieme, ${P} si dividono il conto.`, `Il tavolo parla chiaro: oggi comandano ${V}. ${P} prendono appunti.`, `${P} giurano di aver giocato in tre contro due. Vincono ${V}.`, `I cronisti del regno annotano: vittoria di ${V}, ${P} ci riproveranno.`, `${V} escono dall'arena tra gli applausi, ${P} dalla porta sul retro.`, `Coppia d'acciaio: ${V} non hanno lasciato scampo a ${P}.`, `${P} hanno lottato con coraggio, ma il destino aveva già scelto ${V}.`, `${V} riscuotono la gloria, ${P} solo una pacca sulla spalla.`, `Il menestrello canta di ${V}. ${P} cambiano taverna per stasera.`, `${P} si guardano in faccia e si danno la colpa a vicenda. Vincono ${V}.`, `Il gong della taverna risuona: vittoria di ${V}. ${P} pagano il giro.`, `Un'altra tacca sulle else di ${V}. ${P} preferiscono non contarle.`, `Le campane del borgo suonano per ${V}. Per ${P}, solo un rintocco lontano.`, `Sotto lo sguardo dei cavalieri, ${V} hanno la meglio. ${P} chiedono un minuto di raccoglimento.`, `${P} hanno messo cuore e polmoni, ${V} ci hanno messo l'intesa.`, `Racconteranno che ${P} hanno giocato bene. Racconteranno anche che hanno vinto ${V}.`, `Gli araldi annunciano: «Vittoria per ${V}!». ${P} fingono di non aver sentito.`, `${V} conquistano la partita e un posto d'onore al banchetto. ${P} siedono in fondo.`, `${P} hanno chiesto aiuto agli dei del ping pong. Gli dei tifavano per ${V}.`, `${P} hanno tentato l'assedio, ma le mura di ${V} hanno retto.`, `Partita archiviata: ${V} sorridono, ${P} rimuginano, la taverna applaude.`, `${V} si passano la pallina come due vecchi compagni d'arme. ${P} la rincorrono.`, `Un'intesa da cavalieri della tavola rotonda: vincono ${V}, ${P} prendono nota.`, `${P} si danno il cinque per consolarsi. ${V} se lo danno per festeggiare.`, `Le spie del regno riferiscono: ${V} vincono, ${P} preparano un piano segreto.`, `${V} lasciano il campo come conquistatori. ${P} come turisti.`, `Doppio da manuale per ${V}. ${P} chiedono il manuale in prestito.`, `${V} conquistano il tavolo, ${P} si ritirano a lucidare le racchette.`, `${P} giurano che la rete era storta. Vincono ${V}.`, `Vittoria pulita per ${V}. ${P} danno la colpa alla luce.`] } : {
    cappotto: [`Un set senza graffi… e senza punti per ${P}. Cappotto di ${V}.`, `Il tabellone di ${P} è rimasto quasi pulito come una pergamena nuova. Cappotto di ${V}.`, `Si dice che ${P} abbia chiesto un mantello per coprirsi dal cappotto di ${V}.`, `${V} ha servito il piatto freddo e intero: a ${P} neanche le briciole.`, `Cappotto d'autore: ${V} firma, ${P} incassa.`, `${P} è stato spazzato via come polvere dal pavimento della taverna. Un set da dimenticare!`, `${V} ha servito a ${P} un cappotto fumante. Si consiglia una sciarpa.`, `Si cercano volontari per raccogliere i resti di ${P}. Il ✦ ${M} non perdona.`],
    rival: [`Antica faida, nuovo capitolo: il ✦ ${M} di ${V} piega la nemica di sempre. ${P} giura vendetta.`, `Due mosse nemiche, un solo vincitore: ${V}. ${P} affila la lama per la prossima.`, `La rivalità più antica della gilda si arricchisce di un capitolo: vince ${V}.`, `Gli astri lo avevano previsto, il ✦ ${M} lo ha confermato: ${P} cade ancora.`, `Nemici giurati, un solo tavolo: oggi il regno è di ${V}.`, `${P} aveva giurato vendetta, ma la vendetta oggi ha cambiato strada. Vince ${V}.`, `La profezia si è compiuta: ${V} ha abbattuto la nemica giurata. ${P} medita vendetta.`, `Nella faida eterna delle mosse, oggi trionfa il ✦ ${M}. ${P} torna nel suo antro.`],
    rimonta: [`Sembrava finita, i bardi avevano già scritto la sconfitta. Poi ${V} ha ripreso in mano la spada. ${P} non ci crede ancora.`, `${V} era all'angolo, ${P} pregustava la festa: la festa l'ha fatta ${V}.`, `Primo set a ${P}, poi la partita ha cambiato padrone: rimonta di ${V}!`, `${P} aveva già ordinato da bere per festeggiare. Ha bevuto ${V}.`, `Mai cantare vittoria prima del tempo: ${V} lo insegna a ${P}.`, `Dalle ceneri del primo set rinasce ${V}. ${P} guarda il fuoco e non capisce.`, `${P} pregustava già la vittoria… poi ${V} ha risvegliato il drago. Rimonta!`, `Mai dare per morto ${V}: sotto di un set, ha ribaltato tutto. ${P} ancora se lo chiede.`],
    distruttiva: [`${V} travolge ${P} come un carro da guerra. Restano solo le ruote.`, `Il villaggio di ${P} è stato messo a ferro e fuoco dal ✦ ${M}.`, `${P} ha visto passare la pallina come si guarda passare una cometa: da lontano.`, `Assedio, breccia, resa: ${V} ha preso il castello di ${P} in tempo record.`, `Il ✦ ${M} ha lasciato il segno, e anche qualche livido all'orgoglio di ${P}.`, `Si cercano testimoni che abbiano visto ${P} fare un punto. Finora nessuno.`, `${V} ha giocato col vento in poppa, ${P} con l'ancora calata.`, `Non è stata una partita, è stato un saccheggio: ${V} ha raso al suolo ${P}.`, `${P} cerca ancora la pallina sotto il tavolo. Il ✦ ${M} di ${V} non ha avuto pietà.`,
      `I corvi volano bassi sulle rovine di ${P}: ${V} ha distrutto tutto.`, `${P} ha chiesto l'armistizio a metà partita. ${V} ha rifiutato.`],
    tirata: [`Un soffio, una corda di liuto, un niente: ${V} vince, ${P} recrimina.`, `Il fato ha lanciato la moneta ed è caduta dalla parte di ${V}. ${P} chiede di rilanciarla.`, `Due punti di distanza, mille battiti di cuore: vince ${V}. ${P} non dorme stanotte.`, `Sul filo della spada: un passo falso di ${P}, un colpo giusto di ${V}.`, `La differenza? Un respiro. Il respiro di ${V}. ${P} se lo ricorderà.`, `Ai vantaggi, dove si separano gli eroi dai mortali: vince ${V}.`, `${P} vedeva già la vittoria, ${V} l'ha presa per un soffio.`, `Finale al cardiopalma: ${V} vince sul filo, ${P} a un soffio dall'impresa.`, `Due punti, solo due punti. ${V} esulta, ${P} maledice la sorte e la rete.`,
      `Lame incrociate fino all'ultimo scambio: la spunta ${V}, ma ${P} esce a testa alta.`],
    combattuta: [`Scambi infiniti, cuori in gola: alla fine alza le braccia ${V}. Onore a ${P}.`, `Una battaglia da raccontare ai nipoti: vince ${V}, ma ${P} ha fatto tremare le mura.`, `Fino all'ultimo colpo, fino all'ultima goccia di sudore: la spunta ${V}.`, `Le spade hanno incrociato mille volte. All'ultima, ha prevalso ${V}. Onore a ${P}.`, `Si è giocato fino a notte fonda: vince ${V}, ma ${P} ha conquistato il rispetto della taverna.`, `Duello da ballata: ${V} e ${P} pari fino all'ultimo, poi la spunta ${V}.`, `Nessuno voleva cedere: alla fine ha ceduto ${P}, ma solo per un capello.`, `${V} vince una battaglia che ${P} ricorderà a lungo. Anche ${V}, a dire il vero.`, `Tre set di fuoco e acciaio: la gloria va a ${V}, l'onore anche a ${P}.`, `Battaglia epica: ${V} la spunta, ma ${P} vende cara la pelle.`, `Sudore, sangue e racchette: vince ${V}, ma ${P} merita una pinta.`, `I bardi canteranno di questa sfida. Alla fine la spunta ${V}.`],
    netta: [`${V} ha danzato sul tavolo come un giullare a corte. ${P} ha solo applaudito.`, `Nessuna storia: ${V} comanda dall'inizio alla fine, ${P} insegue l'ombra.`, `${P} cercava un varco, ${V} ha chiuso tutte le porte del castello.`, `${V} ha giocato con il guanto di velluto e il pugno di ferro. ${P} ha sentito solo il ferro.`, `Partita a senso unico: tutte le strade portavano a ${V}.`, `${V} non ha mai rischiato. ${P} non ha mai sperato.`, `Il castello di ${P} è caduto senza combattere troppo. Bandiera di ${V} sulla torre.`, `${V} ha giocato al trotto, ${P} al galoppo, ma nella direzione sbagliata.`, `Dominio totale: ${V} detta legge, ${P} prende appunti.`, `${V} ha passeggiato sul tavolo: per ${P} è stato solo un brutto sogno.`, `Il ✦ ${M} di ${V} non ha lasciato scampo: ${P} torna a casa a piedi.`, `${P} ha visto la pallina solo nei replay. Dominio di ${V}.`],
    normale: [`Le trombe suonano per ${V}: ${P} torna alla locanda a testa bassa.`, `${V} pianta il suo stendardo sul tavolo. ${P} lo guarda da lontano.`, `Il ✦ ${M} colpisce ancora: ${P} non ha trovato contromosse.`, `${P} aveva un piano. ${V} aveva una racchetta. Ha vinto la racchetta.`, `Un altro nome nell'elenco delle vittime di ${V}: oggi tocca a ${P}.`, `${V} vince e saluta la folla. ${P} saluta il pavimento.`, `Cronaca breve: è arrivato ${V}, ha giocato, ha vinto. ${P} conferma.`, `${P} chiede la rivincita al locandiere. ${V} sorride e lucida il trofeo.`, `Gli scudieri di ${V} festeggiano, quelli di ${P} cercano scuse credibili.`, `${V} ha fatto girare la pallina come una moneta d'oro: è uscito il suo lato. ${P} chiede di rilanciarla.`, `${P} giura di aver giocato con la mano sbagliata. ${V} non ci crede.`, `Il tavolo ha un nuovo padrone per oggi: ${V}. ${P} torna in panchina.`, `${V} esce dall'arena tra gli applausi. ${P} esce dalla porta sul retro.`, `Duello concluso: la spada di ${V} era più affilata di quella di ${P}.`, `${P} ha lottato con coraggio, ma il destino aveva già scelto ${V}.`, `Un colpo, un altro, un altro ancora: ${V} non si ferma, ${P} sì.`, `${V} riscuote la gloria, ${P} riscuote solo una pacca sulla spalla.`, `I cronisti del regno annotano: vittoria di ${V}, ${P} ci riproverà.`, `${P} voleva l'impresa, ${V} gli ha lasciato solo la cronaca.`, `Il ✦ ${M} di ${V} ha parlato chiaro. ${P} ascolta in silenzio.`, `${V} si prende la partita e pure l'ultima fetta di torta. ${P} resta a digiuno.`, `Il menestrello accorda il liuto: «Ha vinto ${V}», canta. ${P} si tappa le orecchie.`, `Da sfidante a scudiero in una sola partita: giornata storta per ${P}. Vince ${V}.`, `${V} timbra un'altra vittoria nel registro della gilda. ${P} strappa la pagina.`, `Nemmeno la pozione portafortuna ha salvato ${P}: vince ${V}.`, `${V} gioca, ${P} insegue. Alla fine il tavolo dà ragione a ${V}.`, `${P} aveva scaldato i muscoli per niente: oggi è giornata di ${V}.`, `Il trono della taverna, per stasera, è di ${V}. ${P} porta i boccali.`, `Il gong della taverna risuona tre volte: vittoria di ${V}. ${P} paga il giro.`, `${V} ha preso la mira, ha tirato, ha vinto. ${P} sta ancora prendendo la mira.`, `Un'altra tacca sull'elsa di ${V}. ${P} preferisce non contarle.`, `La pergamena dei vincitori si allunga: c'è anche ${V}. ${P} chiede l'inchiostro per la prossima.`, `${P} è sceso in campo con fiducia, ne è uscito con una lezione. Firmato: ${V}.`, `${V} vince e il gatto della taverna fa le fusa. ${P} non lo prende come un buon segno.`, `Le campane del borgo suonano a festa per ${V}. Per ${P}, solo un rintocco lontano.`, `${V} non ha fretta: aspetta l'errore, lo trova, vince. ${P} lo sa e non può farci niente.`, `Sotto lo sguardo dei cavalieri, ${V} ha la meglio. ${P} chiede un minuto di raccoglimento.`, `${P} ha messo cuore e polmoni, ${V} ci ha messo la racchetta giusta.`, `Il ✦ ${M} esce dal fodero e il duello finisce lì. ${P} rinfodera tutto.`, `${V} vince e si concede un inchino alla corte. ${P} si concede un sospiro.`, `Racconteranno che ${P} ha giocato bene. Racconteranno anche che ha vinto ${V}.`, `La sorte ha guardato da una parte sola, quella di ${V}. ${P} chiede che si giri.`, `${V} mette un altro mattone nella sua leggenda. ${P} ci mette la malta.`, `Mentre ${P} studiava la tattica, ${V} faceva punti.`, `Gli araldi annunciano: «Vittoria per ${V}!». ${P} finge di non aver sentito.`, `${P} esce dal duello con onore e senza vittoria. ${V} esce con tutte e due.`, `Il tavolo è testimone: ${V} ha giocato meglio. ${P} chiede un altro testimone.`, `${V} vince senza fare rumore. ${P} di rumore ne fa parecchio.`, `Il fabbro del villaggio forgerà una medaglia per ${V}. Per ${P}, forse una paletta.`, `${P} aveva portato la fortuna in tasca, ma era bucata. Vince ${V}.`, `${V} ha giocato come se la corona fosse in palio. ${P} come se fosse un martedì qualunque.`, `Le spie del regno riferiscono: ${V} vince ancora, ${P} medita un piano segreto.`, `${V} conquista la partita e un posto d'onore al banchetto. ${P} siede in fondo.`, `Nessun drago, nessun incantesimo: solo ${V} più forte di ${P}, oggi.`, `${P} ha chiesto aiuto agli dei del ping pong. Gli dei tifavano per ${V}.`, `Il giullare di corte ride, ${V} pure. ${P} un po' meno.`, `${V} vince la sfida e lascia a ${P} la gloria degli sconfitti valorosi.`, `${P} ha tentato l'assedio, ma le mura di ${V} hanno retto.`, `Partita archiviata: ${V} sorride, ${P} rimugina, la taverna applaude.`, `${V} conquista il punto decisivo e la serata. ${P} conquista una seconda birra.`, `${P} rientra al castello con una scusa nuova di zecca. La vittoria resta a ${V}.`, `${V} ha giocato con l'eleganza di un principe e la ferocia di un lupo. ${P} ha visto entrambi.`, `Dicono che ${P} stia già pensando alla rivincita. ${V} sta già pensando alla prossima vittoria.`, `${V} lascia il campo come un conquistatore. ${P} lo lascia come un turista.`, `Gli spettatori si dividono: metà applaude ${V}, l'altra metà consola ${P}.`, `${V} incassa e ringrazia. ${P} ringrazia lo stesso, ma a denti stretti.`, `Un altro duello, un altro sigillo di ${V} sul registro. ${P} cerca la gomma.`, `${P} si è battuto da leone, ma ${V} aveva gli artigli più lunghi.`, `${V} conquista il tavolo, ${P} si ritira a lucidare la racchetta.`, `${P} giura che la rete era storta. Vince ${V}.`, `Vittoria pulita per ${V}. ${P} dà la colpa alla luce.`, `${V} incassa la vittoria e offre da bere. ${P} paga il conto.`] };
  const k = cappotto(m) ? "cappotto" : vittoriaRivale(m).length ? "rival" : rimonta ? "rimonta" : fz === "distruttiva" ? "distruttiva" : fz === "tirata" ? "tirata"
    : combattuta ? "combattuta" : netta ? "netta" : "normale";
  return { k, F: F[k] };
}
/* la frase di ogni partita: scelta una volta per tutte, in ordine di tempo, evitando di ripetere
   una delle frasi usate nelle ultime partite dello stesso tipo (così due cronache vicine non sono mai uguali) */
function cronaca(m) {
  if (m.status !== "confirmed") return "";
  const D = S.data, x = cronacaDati(m), conf = D.tutte.filter(y => y.status === "confirmed");
  const firma = conf.length + "|" + (conf[conf.length - 1] || {}).id + "|" + D.members.map(y => y.no_sfotto ? 1 : 0).join("");
  if (D._frasiFirma !== firma) {
    D._frasiFirma = firma; D._frasi = {}; const recenti = [];
    conf.slice().sort((a, b) => String(a.played_on).localeCompare(String(b.played_on)) || String(a.created_at).localeCompare(String(b.created_at))).forEach(y => {
      const d = cronacaDati(y), n = d.F.length, finestra = Math.min(n - 1, 25);
      let i = hashN(y.id, n);
      for (let t = 0; t < n; t++) { const c = (i + t) % n; if (!recenti.slice(-80).filter(r => r[0] === d.k).slice(-finestra).some(r => r[1] === c)) { i = c; break; } }
      D._frasi[y.id] = i; recenti.push([d.k, i]);
    });
  }
  const i = D._frasi[m.id];
  return x.F[i != null && i < x.F.length ? i : hashN(m.id, x.F.length)];
}
const EMOJI = ["🔥", "😂", "🥶", "🫡", "🤡"];
function reazioniHtml(m, tocca) {
  const D = S.data, R = (D.reazioni || []).filter(r => r.match_id === m.id), mia = (R.find(r => r.user_id === uid()) || {}).emoji;
  if (m.status !== "confirmed" || !perdenti(m).every(sfottoOk)) return "";
  if (!tocca) { const c = EMOJI.map(e => [e, R.filter(r => r.emoji === e).length]).filter(x => x[1]); return c.length ? `<div class="reaz">${c.map(([e, n]) => `<span>${e} ${n}</span>`).join("")}</div>` : ""; }
  return `<div class="reaz tocca">${EMOJI.map(e => { const n = R.filter(r => r.emoji === e).length; return `<button type="button" data-rea="${e}" data-rmid="${m.id}" class="${mia === e ? "on" : ""}">${e}${n ? ` <b>${n}</b>` : ""}</button>`; }).join("")}</div>
    ${R.length ? `<p class="hint" style="margin:6px 0 0">${R.map(r => `${r.emoji} ${esc(D.name(r.user_id))}`).join(" · ")}</p>` : ""}`;
}
// premi scherzosi della settimana scorsa (da lunedì a domenica) e cappotti degli ultimi 7 giorni
function premiSettimana() {
  const D = S.data, oggi = new Date(), lun = new Date(oggi); lun.setDate(oggi.getDate() - ((oggi.getDay() + 6) % 7) - 7);
  const iso = d => d.toISOString().slice(0, 10), da = iso(lun), a = iso(new Date(lun.getTime() + 6 * 864e5)), sette = iso(new Date(oggi.getTime() - 7 * 864e5));
  const sett = D.tutte.filter(m => m.status === "confirmed" && m.played_on >= da && m.played_on <= a);
  const conta = f => { const c = {}; sett.forEach(m => f(m).forEach(id => { if (sfottoOk(id)) c[id] = (c[id] || 0) + 1; })); return c; };
  const top = (c, min) => { const e = Object.entries(c).filter(([, n]) => n >= min).sort((x, y) => y[1] - x[1]); return e.length && (e.length === 1 || e[0][1] > e[1][1]) ? e[0] : null; };
  const premi = [], icone = {};
  const metti = (ico, nome, perche, r) => { if (!r) return; premi.push({ ico, nome, id: r[0], perche: perche(r[1]) }); (icone[r[0]] = icone[r[0]] || []).push(ico); };
  metti("🥄", "Cucchiaio di legno", n => `${n} sconfitte`, top(conta(perdenti), 2));
  metti("🧱", "Muro di gomma", n => `${n} ${n === 1 ? "partita persa" : "partite perse"} al terzo set`, top(conta(m => m.sets.length >= 3 ? perdenti(m) : []), 1));
  metti("🎭", "Re del dramma", n => `${n} ${n === 1 ? "rimonta subita" : "rimonte subite"}`, top(conta(m => { const sw = setW(m); return sw.length >= 2 && sw[0][0] < sw[0][1] ? perdenti(m) : []; }), 1));
  const giocato = new Set(sett.flatMap(gioc)), fermi = D.members.filter(x => x.status === "approved" && !giocato.has(x.user_id) && sfottoOk(x.user_id) && D.tutte.some(m => m.status === "confirmed" && gioc(m).includes(x.user_id)));
  if (fermi.length && sett.length) { const ult = id => Math.max(...D.tutte.filter(m => gioc(m).includes(id)).map(m => +new Date(m.played_on))); const f = fermi.sort((x, y) => ult(x.user_id) - ult(y.user_id))[0];
    metti("🐢", "Bradipo del tavolo", () => "nessuna partita in settimana", [f.user_id, 0]); }
  D.tutte.filter(m => m.status === "confirmed" && m.played_on >= sette && cappotto(m) && perdenti(m).every(sfottoOk)).forEach(m => {
    perdenti(m).forEach(id => (icone[id] = icone[id] || []).includes("🧥") || icone[id].push("🧥")); vincitori(m).forEach(id => (icone[id] = icone[id] || []).includes("🔨") || icone[id].push("🔨")); });
  // serie vincenti e campione del mese (sono complimenti: valgono per tutti)
  D.members.filter(x => x.status === "approved").forEach(x => { const id = x.user_id, sg = segnoSerie(id), ic = icone[id] = icone[id] || [];
    if (sg) ic.unshift(sg[1]); if (D.serie.campione === id) ic.unshift("👑"); });
  // 🗿 pietrificato: le ultime 3 partite tutte perse; 🥣 mendicante: sotto i 900 punti in classifica
  D.members.filter(x => x.status === "approved" && sfottoOk(x.user_id)).forEach(x => { const id = x.user_id, ic = icone[id] = icone[id] || [];
    if (pietrificato(id)) ic.push("🗿"); const pl = D.players[id]; if (pl && pl.w + pl.l && pl.elo < 900) ic.push("🥣"); });
  return { premi, icone, da, a };
}
const pietrificato = id => { const ult = S.data.tutte.filter(m => m.status === "confirmed" && gioc(m).includes(id)).slice(-3); return ult.length === 3 && ult.every(m => perdenti(m).includes(id)); };
// la scheda di un altro giocatore: vendetta in sospeso e soprannome (solo in singolo)
function sfottoScheda(id) {
  const D = S.data, me = uid(), righe = [];
  const tra = (a, b) => D.matches.filter(m => m.status === "confirmed" && [m.p1, m.p2].includes(a) && [m.p1, m.p2].includes(b));
  if (id !== me) { const ult = tra(me, id).slice(-1)[0];
    if (ult && ult.winner === id && sfottoOk(me)) righe.push(`⚔️ <b>Vendetta in sospeso</b>: l'ultima l'ha vinta ${esc(D.name(id))}. Battilo per chiudere i conti.`);
    if (ult && ult.winner === me && sfottoOk(id)) righe.push(`😎 L'ultima l'hai vinta tu: ${esc(D.name(id))} medita vendetta.`); }
  if (sfottoOk(id)) {
    const cli = D.members.filter(x => x.user_id !== id && x.status === "approved").map(x => [x.user_id, tra(id, x.user_id).filter(m => m.winner === x.user_id).length]).filter(x => x[1] >= 5).sort((a, b) => b[1] - a[1])[0];
    if (cli) righe.push(`🏷️ <b>Il cliente preferito di ${esc(D.name(cli[0]))}</b>: ${cli[1]} sconfitte contro di lui.`);
    if (pietrificato(id)) righe.push(`🗿 <b>Pietrificato</b>: tre sconfitte di fila. Torna di carne alla prima vittoria.`);
    const pl = D.players[id]; if (pl && pl.w + pl.l && pl.elo < 900) righe.push(`🥣 <b>Il mendicante di punti</b>: sotto quota 900. Qualcuno gli offra una partita facile!`);
  }
  return righe.length ? `<div class="card"><h3>😜 Beffe</h3>${righe.map(r => `<p class="sfo">${r}</p>`).join("")}</div>` : "";
}

/* ---------- cassetto delle idee ---------- */
const IDEA_TIPI = { idea: "Nuova idea", problema: "Qualcosa non va", altro: "Altro" };
const IDEA_ICO = { idea: "💡", problema: "🛠️", altro: "💬" };
const IDEA_STATI = { nuova: "Inviata", letta: "Letta", in_lavorazione: "In lavorazione", fatta: "Fatta!", scartata: "Non per ora" };

/* ---------- domanda di conferma: scheda dal basso sull'app sfocata (al posto della finestrella dell'iPhone) ---------- */
/* ---------- novità degli aggiornamenti ----------
   Ogni voce: [versione in cui è arrivata, testo]. Nel pannello Sviluppatore si scelgono quelle da comunicare al rilascio. */
const NOVITA = [
  [13, "🛡️ Blasone: la tua bacheca con statistiche, imprese, premi e il grafico dei tuoi punti"],
  [13, "📖 Ogni mossa ha la sua leggenda epica, da leggere nella scheda di ogni giocatore"],
  [13, "🏆 Podio dei primi tre in classifica; la classifica ora è dentro Cronache"],
  [13, "⚜️ Tornei finiti con campione, podio e cronaca della finale"],
  [13, "🤝 Partite in doppio, con la loro classifica"],
  [13, "🎯 Partite da 1 o 3 set: quelle da 3 valgono di più"],
  [13, "🔥 Serie di vittorie, taglie e bonus per chi vince tanto"],
  [13, "🏅 15 imprese, con mosse speciali da sbloccare"],
  [13, "👑 Campione del mese"],
  [13, "⚡ Rivalità tra mosse, con i loro trofei"],
  [13, "😜 Beffe: cronache epiche, reazioni, premi della settimana (si possono spegnere)"],
  [13, "📰 Diario della taverna: tutte le cronache, settimana per settimana"],
  [13, "📅 Si possono segnare partite già giocate"],
  [13, "✏️ «Non è andata così»: proponi il punteggio giusto"],
  [13, "🗂️ La classifica riparte ogni anno, con l'archivio delle stagioni"],
  [13, "🎨 Temi colore e aspetto chiaro o scuro automatico"],
  [13, "🔐 Accesso solo con Face ID"],
  [13, "💡 Cassetto delle idee per proporre migliorie"],
  [13, "🏰 Nuova grafica medievale e nuova icona"],
  [13, "⚙️ Gilda riordinata: impostazioni, amministratore e guida"],
  [13, "👈 Per tornare indietro basta scorrere dal bordo sinistro dello schermo"],
  [13, "🔢 «Solo chi ha vinto»: segni in un colpo quante ne ha vinte ognuno, e si confermano tutte insieme"],
  [14, "🔔 Quando esce una nuova versione compare un avviso: un tocco e l'app si aggiorna"],
  [14, "🏆 Tornei: segni un set alla volta, il parziale resta salvato e chiudi con «Fine partita»"],
  [14, "👀 Tornei: i parziali li vedono tutti mentre si gioca"],
  [14, "⚡ Tornei: il risultato vale subito, senza conferma"],
  [14, "👀 Tornei: chi non gioca li segue da osservatore; segnano e chiudono solo i giocatori"],
  [14, "✅ Tornei: controlli sui set e il torneo si chiude solo a partite finite"],
  [14, "🎯 Set a 21 punti (o a 11, se preferite): si sceglie per ogni partita e per ogni torneo"],
  [15, "⚖️ Le partite contano subito: si confermano solo se qualcuno le contesta"],
  [15, "⚜️ Il podio dei tornei prende punti in classifica: +20 al primo, +10 al secondo, +5 al terzo"],
  [15, "📜 Nuovo in Gilda: il Regolamento completo di punti, classifiche, esperienza e imprese"],
];
function novitaScelte() {
  const sc = S.scelte; if (!sc) return [];
  return NOVITA.map((x, i) => [i, x]).filter(([i, x]) => x[0] > ((S.dev || {}).rilasciata || 0) && sc.on[i]).map(([i, x]) => (sc.testi[i] != null ? sc.testi[i] : x[1]).trim())
    .concat(sc.extra.map(t => t.trim())).filter(Boolean);
}
const aggiornaConta = () => { const n = novitaScelte().length, e = $("#nv-conta"); if (e) e.textContent = `${n} novità da comunicare${n ? "" : ": nessuna finestra di novità per gli altri"}.`; };
function mostraNovita(v, voci, anteprima) {
  // altezza fissa: se le novità non ci stanno, si dividono in più schede (niente scorrimento)
  const ov = document.createElement("div"); ov.className = "foglio-ov";
  ov.innerHTML = `<div class="foglio novita" role="dialog"><div class="nv-t">📜 Novità dalla bottega</div><h3></h3><ul class="nv-list"></ul>
    <div class="nv-dots"></div><div class="g-nav nv-nav"></div></div>`;
  document.body.appendChild(ov);
  // per misurare, la scheda deve essere già completa: titolo, puntini e pulsanti al loro posto
  ov.querySelector("h3").textContent = `Versione ${v} · 1 di 9`; ov.querySelector(".nv-dots").innerHTML = "<i></i>";
  ov.querySelector(".nv-nav").innerHTML = `<button class="btn">‹ Indietro</button><button class="btn pri">Avanti ›</button>`;
  const ul = ov.querySelector(".nv-list"), li = x => `<li>${esc(x)}</li>`, pagine = []; let cur = [];
  for (const x of voci) { ul.innerHTML = cur.concat([x]).map(li).join(""); if (cur.length && ul.scrollHeight > ul.clientHeight + 1) { pagine.push(cur); cur = [x]; } else cur.push(x); }
  pagine.push(cur);
  const chiudi = () => { ov.classList.add("via"); setTimeout(() => ov.remove(), 180); if (!anteprima) try { localStorage.setItem("pp-novita-" + uid(), String(v)); } catch (e) { } };
  const mostra = n => {
    const ultima = n === pagine.length - 1;
    ov.querySelector("h3").textContent = `Versione ${v}` + (pagine.length > 1 ? ` · ${n + 1} di ${pagine.length}` : "");
    ul.innerHTML = pagine[n].map(li).join("");
    ov.querySelector(".nv-dots").innerHTML = pagine.length > 1 ? pagine.map((_, k) => `<i class="${k === n ? "on" : ""}"></i>`).join("") : "";
    ov.querySelector(".nv-nav").innerHTML = (n ? `<button class="btn" data-ind>‹ Indietro</button>` : "") +
      `<button class="btn pri" data-av>${ultima ? (anteprima ? "Chiudi l'anteprima" : "Alla battaglia!") : "Avanti ›"}</button>`;
    ov.querySelector("[data-av]").onclick = () => ultima ? chiudi() : mostra(n + 1);
    if (n) ov.querySelector("[data-ind]").onclick = () => mostra(n - 1);
  };
  ov.onclick = e => { if (e.target === ov) chiudi(); };
  mostra(0);
}
// agli altri le novità compaiono una volta sola, alla prima apertura della versione appena rilasciata
function novitaDaMostrare() {
  const d = S.dev; if (!d || (window.PP_BASE || "./") === "./" || d.rilasciata !== VERSIONE || !(d.novita || []).length || document.querySelector(".foglio-ov")) return;
  let vista = 0; try { vista = +localStorage.getItem("pp-novita-" + uid()) || 0; } catch (e) { return; }
  if (vista < VERSIONE) mostraNovita(VERSIONE, d.novita);
}

/* ---------- QR code disegnato dall'app (nessun servizio esterno: il codice d'invito non esce da qui) ---------- */
const QR_M = [0, [10, [16]], [16, [28]], [26, [44]], [18, [32, 32]], [24, [43, 43]], [16, [27, 27, 27, 27]], [18, [31, 31, 31, 31]], [22, [38, 38, 39, 39]], [22, [36, 36, 36, 37, 37]]],
  QR_AL = [0, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46]];
function qrMatrice(testo) {
  const by = [...new TextEncoder().encode(testo)], v = QR_M.findIndex((x, i) => i && x[1].reduce((a, b) => a + b) >= by.length + 2);
  if (v < 1) return null;
  const [ec, bl] = QR_M[v], tot = bl.reduce((a, b) => a + b), n = 17 + 4 * v, bits = [];
  const push = (x, k) => { for (let i = k - 1; i >= 0; i--) bits.push(x >> i & 1); };
  push(4, 4); push(by.length, 8); by.forEach(b => push(b, 8)); push(0, Math.min(4, tot * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const dati = []; for (let i = 0; i < bits.length; i += 8) dati.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let i = 0; dati.length < tot; i++) dati.push(i % 2 ? 17 : 236);
  // correzione d'errore (Reed-Solomon)
  const E = [], Lg = []; for (let i = 0, x = 1; i < 255; i++) { E[i] = x; Lg[x] = i; x = x << 1 ^ (x > 127 ? 285 : 0); }
  const mul = (a, b) => a && b ? E[(Lg[a] + Lg[b]) % 255] : 0;
  let gen = [1]; for (let i = 0; i < ec; i++) { const g = gen.concat(0); gen.forEach((c, j) => g[j + 1] ^= mul(c, E[i])); gen = g; }
  let p = 0; const D = bl.map(k => dati.slice(p, p += k)), C = D.map(d => { const r = d.concat(Array(ec).fill(0)); for (let i = 0; i < d.length; i++) { const f = r[i]; if (f) gen.forEach((c, j) => r[i + j] ^= mul(c, f)); } return r.slice(d.length); });
  const cw = []; for (let i = 0; i < Math.max(...bl); i++) D.forEach(d => i < d.length && cw.push(d[i])); for (let i = 0; i < ec; i++) C.forEach(c => cw.push(c[i]));
  const M = Array.from({ length: n }, () => Array(n).fill(0)), F = M.map(r => r.slice()), metti = (y, x, b) => { if (y >= 0 && x >= 0 && y < n && x < n) { M[y][x] = +b; F[y][x] = 1; } };
  [[0, 0], [0, n - 7], [n - 7, 0]].forEach(([a, b]) => { for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) metti(a + y, b + x, y >= 0 && y < 7 && x >= 0 && x < 7 && (y % 6 === 0 || x % 6 === 0 || (y > 1 && y < 5 && x > 1 && x < 5))); });
  const al = QR_AL[v], u = al.length - 1; al.forEach((a, i) => al.forEach((b, j) => { if ((!i && !j) || (!i && j === u) || (i === u && !j)) return; for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) metti(a + y, b + x, Math.max(Math.abs(y), Math.abs(x)) !== 1); }));
  for (let i = 8; i < n - 8; i++) { metti(6, i, i % 2 === 0); metti(i, 6, i % 2 === 0); }
  const formato = m => { let r = m; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 0x537; const f = (m << 10 | r) ^ 0x5412, b = i => f >> i & 1;   // livello M = 00
    for (let i = 0; i < 6; i++) metti(i, 8, b(i)); metti(7, 8, b(6)); metti(8, 8, b(7)); metti(8, 7, b(8)); for (let i = 9; i < 15; i++) metti(8, 14 - i, b(i));
    for (let i = 0; i < 8; i++) metti(8, n - 1 - i, b(i)); for (let i = 8; i < 15; i++) metti(n - 15 + i, 8, b(i)); metti(n - 8, 8, 1); };
  formato(0);
  if (v > 6) { let r = v; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >> 11) * 0x1F25; const f = v << 12 | r; for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, b = Math.floor(i / 3); metti(a, b, f >> i & 1); metti(b, a, f >> i & 1); } }
  let k = 0; for (let x = n - 1; x > 0; x -= 2) { if (x === 6) x = 5; for (let i = 0; i < n; i++) { const y = (x + 1 & 2) ? i : n - 1 - i; for (const c of [x, x - 1]) if (!F[y][c]) { M[y][c] = k < cw.length * 8 ? cw[k >> 3] >> 7 - (k & 7) & 1 : 0; k++; } } }
  const MK = [(y, x) => (y + x) % 2, y => y % 2, (y, x) => x % 3, (y, x) => (y + x) % 3, (y, x) => ((y >> 1) + Math.floor(x / 3)) % 2, (y, x) => y * x % 2 + y * x % 3, (y, x) => (y * x % 2 + y * x % 3) % 2, (y, x) => ((y + x) % 2 + y * x % 3) % 2];
  const gira = m => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!F[y][x] && !MK[m](y, x)) M[y][x] ^= 1; };
  const pena = () => { let t = 0, neri = 0; for (let y = 0; y < n; y++) for (const g of [i => M[y][i], i => M[i][y]]) { let c = 1; for (let i = 1; i < n; i++) { if (g(i) === g(i - 1)) { if (++c === 5) t += 3; else if (c > 5) t++; } else c = 1; } }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { neri += M[y][x]; if (y && x && M[y][x] === M[y - 1][x] && M[y][x] === M[y][x - 1] && M[y][x] === M[y - 1][x - 1]) t += 3; }
    return t + Math.floor(Math.abs(neri * 20 / n / n - 10)) * 10; };
  let best = 0, min = 1e9; for (let m = 0; m < 8; m++) { gira(m); formato(m); const t = pena(); if (t < min) { min = t; best = m; } gira(m); }
  gira(best); formato(best); return M;
}
function qrSvg(testo) {
  const M = qrMatrice(testo); if (!M) return ""; const n = M.length + 8;
  return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR code dell'invito"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#111" d="${M.map((r, y) => r.map((b, x) => b ? `M${x + 4} ${y + 4}h1v1h-1z` : "").join("")).join("")}"/></svg>`;
}

function domanda(testo, si) {
  return new Promise(ok => {
    const ov = document.createElement("div"); ov.className = "foglio-ov";
    const pericolo = /^(Elimin|Togli|Annull|Rifiut|Uscire)/.test(testo);
    ov.innerHTML = `<div class="foglio" role="alertdialog"><p>${esc(testo)}</p><div class="g-nav"><button class="btn" data-r="0">Annulla</button><button class="btn ${pericolo ? "rosso" : "pri"}" data-r="1">${esc(si || (pericolo ? "Sì, procedi" : "Conferma"))}</button></div></div>`;
    const chiudi = r => { ov.classList.add("via"); setTimeout(() => ov.remove(), 180); ok(r); };
    ov.onclick = e => { if (e.target === ov) chiudi(false); };
    ov.querySelectorAll("[data-r]").forEach(b => b.onclick = () => chiudi(b.dataset.r === "1"));
    document.body.appendChild(ov);
  });
}

// come domanda(), ma chiede anche un testo (es. il motivo); restituisce il testo o null
function domandaTesto(testo, segnaposto, si) {
  return new Promise(ok => {
    const ov = document.createElement("div"); ov.className = "foglio-ov";
    ov.innerHTML = `<div class="foglio" role="dialog"><p>${esc(testo)}</p><textarea rows="3" maxlength="300" placeholder="${esc(segnaposto || "")}"></textarea><p class="err" style="margin:6px 2px 0;font-size:13px"></p>
      <div class="g-nav" style="margin-top:10px"><button class="btn" data-r="0">Annulla</button><button class="btn rosso" data-r="1">${esc(si || "Conferma")}</button></div></div>`;
    const chiudi = r => { ov.classList.add("via"); setTimeout(() => ov.remove(), 180); ok(r); };
    ov.onclick = e => { if (e.target === ov) chiudi(null); };
    ov.querySelector('[data-r="0"]').onclick = () => chiudi(null);
    ov.querySelector('[data-r="1"]').onclick = () => { const t = ov.querySelector("textarea").value.trim(); if (t.length < 3) return ov.querySelector(".err").textContent = "Scrivi il motivo"; chiudi(t); };
    document.body.appendChild(ov); setTimeout(() => ov.querySelector("textarea").focus(), 250);
  });
}

/* ---------- guida: compare al primo accesso, si riapre da Gruppo › Guida all'app ---------- */
const guidaVista = () => { try { return !!localStorage.getItem("pp-guida-" + uid()); } catch (e) { return true; } };
function viewGuida(i) {
  i = i || 0; S.guida = i;
  const A = window.AVATARS || {}, ic = k => A[k] ? A[k].svg : "";
  const esAura = [["", "Lv 1–2"], ["aura1", "Lv 3–4 bronzo"], ["aura2", "Lv 5–6 argento"], ["aura3", "Lv 7–8 oro"], ["aura4", "Lv 9 fuoco"]];
  const P = [
    ["logo", `Benvenuto, ${esc(((S.data.members.find(m => m.user_id === uid()) || {}).display_name || "gentiluomo").split(" ")[0])}`, `<p>Questa non è solo un'app per segnare partite di ping pong.</p>
      <p>È un <b>campo d'onore</b>: qui si sfidano <b>gentiluomini e gentildonne</b> della racchetta, ognuno con la sua <b>mossa</b>, il suo <b>livello</b> e la sua <b>reputazione</b> da difendere.</p>
      <div class="g-box">⚔️ Si combatte duro al tavolo, si rispettano le regole, si segnano i risultati con lealtà… e poi ci si prende in giro alla taverna. Con stile.</div>
      <p class="g-motto">«Vinci con onore, perdi con dignità,<br>sfotti con eleganza.»</p>`],
    ["🏓", "Il campo di battaglia", `<p>Qui tieni la <b>classifica</b>, le <b>partite</b> e i <b>tornei</b> del gruppo.</p>
      <div class="g-tabs"><span>🛡️ <b>Blasone</b> la tua bacheca: statistiche, imprese e premi</span><span>📖 <b>Cronache</b> la classifica, lo storico delle partite e quelle contestate</span><span>⚔️ <b>Duello</b> segna una nuova partita</span><span>🏆 <b>Giostre</b> i tornei: gironi ed eliminazione diretta</span><span>👥 <b>Gilda</b> il gruppo: giocatori, profilo e impostazioni</span></div>`],
    ["⚔️", "Segnare una partita", `<ol><li>Tocca <b>Duello</b> e scegli <b>Singolo</b> o <b>Doppio</b>.</li><li>Scegli l'avversario (nel doppio: prima il tuo compagno, poi la squadra avversaria).</li><li>Scegli set a <b>21</b> o a <b>11</b> (2 punti di scarto ai vantaggi), <b>1</b> o <b>3 set</b>, e scrivi i punteggi.</li></ol>
      <div class="g-box">✅ La partita conta <b>subito</b>. Se il punteggio è sbagliato tocca <b>Contesta</b> e scrivi quello giusto: allora vale solo quando lo confermano tutti i giocatori.</div>`],
    ["📊", "Punti e classifica", `<p>Tutti partono da <b>1000 punti</b>. A ogni partita <b>chi vince prende punti dall'avversario</b>: così la classifica dice chi è più forte adesso, non chi gioca di più.</p>
      <table class="g-tab"><tr><td>Batti uno <b>più forte</b></td><td>tanti punti 🔥</td></tr><tr><td>Batti uno <b>alla pari</b></td><td>metà posta</td></tr><tr><td>Batti uno <b>più debole</b></td><td>pochi punti</td></tr><tr><td>Posta massima</td><td>20 (1 set) · <b>30</b> (3 set)</td></tr></table>
      <p class="hint">Es.: tu e Marco a 1000, vinci al meglio dei 3 → 1015 a 985.</p>
      <div class="g-box">⏳ Appena arrivi sei <b>fuori classifica</b>: entri con la tua <b>prima partita in singolo</b>.</div>`],
    ["🎆", "Ogni anno si riparte", `<p>La classifica vale per l'<b>anno solare</b>: il <b>31 dicembre</b> si chiude e a gennaio tutti ripartono da 1000.</p>
      <div class="g-box">📜 Le classifiche finali restano nell'<b>Archivio delle stagioni</b>, in fondo alla <b>Classifica</b> (in Cronache), con il podio 🥇🥈🥉 e i tornei vinti.</div>
      <p>Le classifiche sono tre: <b>Generale</b>, <b>Dal mio ingresso</b> (solo le partite da quando sei nel gruppo) e <b>Doppio</b>, separata dal singolo.</p>`],
    ["⭐", "Livelli ed esperienza", `<p>Il <b>livello</b> invece non si azzera mai: sale con l'esperienza di tutte le partite giocate.</p>
      <table class="g-tab"><tr><th></th><th>1 set</th><th>3 set</th></tr><tr><td>Partita giocata</td><td>7</td><td>10</td></tr><tr><td>Partita vinta</td><td>20</td><td><b>30</b></td></tr></table>
      <div class="g-box">👥 In doppio l'esperienza vale la metà. Il livello si vede accanto al nome, con il suo titolo: più sali, più la tua mossa si potenzia.</div>`],
    ["🏰", "I nove livelli", `<p>Dalla taverna al trono: ecco la scalata.</p>
      <div class="g-lv">${LIVELLI.map(([x, n, e], k) => `<span>${e} <b>Lv ${k + 1}</b> ${esc(n)}</span>`).join("")}</div>`],
    ["🔥", "Serie vincenti", `<p>Vinci di fila e accanto al nome compare un marchio, che sparisce alla prima sconfitta.</p>
      <table class="g-tab"><tr><td>🔥 <b>In fiamme</b></td><td>3 di fila</td></tr><tr><td>⚡ <b>Inarrestabile</b></td><td>5 di fila · <b>+2 punti</b></td></tr><tr><td>🐉 <b>Leggenda vivente</b></td><td>8 di fila · aura di fuoco</td></tr><tr><td>Dieci di fila</td><td><b>+5 punti</b> in classifica</td></tr></table>
      <div class="g-box">⭐ Dalla 3ª vittoria di fila prendi <b>esperienza extra</b> (+5, +10, +15). 💰 Chi è in serie ha una <b>taglia</b>: chi lo ferma la incassa in esperienza.</div>`],
    ["🏅", "Imprese e mosse speciali", `<p>Nella scheda di ognuno ci sono <b>15 imprese</b> da collezionare: prima vittoria, 10, 50, 100, 150 e 200 vittorie, una giostra vinta, serie, rimonte, cappotti… Restano <b>per sempre</b>, non si azzerano a gennaio. <b>Tocca un'impresa</b> per leggere la sua leggenda. Quando ne conquisti una, il <b>Blasone</b> te la annuncia: leggi la storia e archiviala.</p>
      <div class="g-box">✨ Alcune imprese sbloccano le <b>mosse speciali</b> con la cornice d'oro, come il <i>Drago d'oro</i> o la <i>Corona dei mille regni</i>. Le più difficili sbloccano gli <b>sfondi</b>: elmo, lupo, stemma, castello, drago, mago e teschio (Gilda › Impostazioni).</div>
      <p>👑 Chi vince più partite nel mese è <b>Campione del mese</b> e porta la corona per tutto il mese dopo.</p>`],
    ["✦", "La tua mossa", `<p>La <b>mossa</b> è la tua immagine nel gruppo: tipo <i>Racchetta di fuoco</i> o <i>Top spin del demone</i>.</p>
      <div class="g-box">🔒 Ognuno ha la <b>sua</b>: quelle già prese non si possono scegliere. È <b>obbligatoria</b> e la cambi quando vuoi da Gilda › Impostazioni › Profilo.</div>
      <p>Quando vinci, sotto la partita compare <b>«Vince con ✦ la tua mossa»</b>. E più sali di livello, più la mossa si potenzia:</p>
      <div class="g-aure">${esAura.map(([c, t]) => `<span><span class="av img ${c}" style="width:46px;height:46px">${ic("a01")}</span><small>${t}</small></span>`).join("")}</div>`],
    ["⚔️", "Rivalità", `<p>Ogni mossa ha una <b>nemica giurata</b>: per esempio il <i>ghiaccio</i> contro il <i>vulcano</i>, il <i>samurai</i> contro il <i>ninja</i>.</p>
      <div class="g-riv"><span class="av img" style="width:52px;height:52px">${ic("a05")}</span><b>VS</b><span class="av img" style="width:52px;height:52px">${ic("a09")}</span></div>
      <div class="g-box">🏆 Se batti chi ha la tua mossa nemica vinci un <b>trofeo rivalità</b>, e la partita viene segnata con <b>⚔️ rivalità</b>. I trofei sono nella scheda di ogni giocatore e <b>non cambiano i punti</b>.</div>`],
    ["😜", "Beffe: le cronache", `<p>Qui ci si prende in giro, ma con gentilezza: solo frasi scritte dall'app, mai testo libero, e <b>nessuna beffa cambia i punti</b>.</p>
      <p><b>📜 Cronaca epica</b>: sotto ogni partita i bardi raccontano com'è andata, guardando anche i punti: <b>tirata</b> se finisce sul filo (22-20), <b>distruttiva</b> se il perdente fa meno della metà (21-10).</p>
      <div class="g-cron"><i>«Il ✦ Top spin del demone di Marco non ha lasciato scampo: Luca torna a casa a piedi.»</i><small>vittoria netta</small></div>
      <p>Tutte le cronache, settimana per settimana, sono nel <b>📰 Diario della taverna</b>, il terzo tasto in alto in <b>Cronache</b>.</p>`],
    ["🔥", "Beffe: le reazioni", `<p>Apri una partita e reagisci con un'emoji. Una sola per partita: tocca di nuovo per toglierla.</p>
      <div class="g-reaz"><span>🔥<small>che colpi!</small></span><span>😂<small>che ridere</small></span><span>🥶<small>gelato</small></span><span>🫡<small>rispetto</small></span><span>🤡<small>pagliaccio</small></span></div>
      <div class="g-box">👀 Tutti vedono chi ha reagito e con cosa. Nell'elenco delle partite compaiono i conteggi, tipo <b>😂 3 🔥 1</b>.</div>`],
    ["🏅", "Beffe: premi e marchi", `<p>Ogni <b>lunedì</b> arrivano i premi scherzosi della settimana prima, in cima alla <b>Classifica</b>:</p>
      <table class="g-tab"><tr><td>🥄 <b>Cucchiaio di legno</b></td><td>più sconfitte</td></tr><tr><td>🧱 <b>Muro di gomma</b></td><td>più partite perse al 3° set</td></tr><tr><td>🎭 <b>Re del dramma</b></td><td>più rimonte subite</td></tr><tr><td>🐢 <b>Bradipo del tavolo</b></td><td>nessuna partita in settimana</td></tr></table>`],
    ["🧥", "Beffe: i marchi", `<p>Accanto al nome compaiono dei <b>marchi</b>, che vanno e vengono:</p>
      <table class="g-tab"><tr><td>🧥 / 🔨</td><td>ha preso / ha dato un <b>cappotto</b> (un set con 2 punti o meno, 4 nei set a 21), per 7 giorni</td></tr><tr><td>🗿</td><td><b>Pietrificato</b>: 3 sconfitte di fila, la foto diventa di pietra fino alla prima vittoria</td></tr><tr><td>🥣</td><td><b>Mendicante di punti</b>: sotto i 900 punti</td></tr></table>
      <p class="hint">Nessun marchio cambia i punti.</p>`],
    ["⚔️", "Beffe: vendette e soprannomi", `<p>Nella <b>scheda di ogni giocatore</b> trovi il riquadro 😜 Beffe:</p>
      <div class="g-box">⚔️ <b>Vendetta in sospeso</b>: se l'ultima partita contro di lui l'hai persa, te lo ricorda finché non lo batti. Se l'hai vinta tu: «😎 medita vendetta».</div>
      <div class="g-box">🏷️ <b>Soprannome</b>: dopo 5 sconfitte contro la stessa persona diventi «Il cliente preferito di…».</div>
      <p><b>Non ti va di essere preso in giro?</b> In <b>Gilda › Impostazioni › 😜 Beffe su di me</b> scegli <b>No, grazie</b>: le tue sconfitte avranno una frase gentile e niente reazioni, premi, marchi o soprannomi su di te.</p>`],
    ["🔐", "Entra con il volto", `<p>Con <b>Face ID</b> (o l'impronta) entri senza scrivere la password.</p>
      <ol><li>Vai in <b>Gilda › Impostazioni</b> e tocca <b>Attiva Face ID</b>.</li><li>Da quel momento, aprendo l'app vedi solo il pulsante <b>Face ID</b>: lo tocchi ed entri.</li><li>Se qualcosa non va, sotto c'è <b>Usa la password</b>.</li></ol>
      <div class="g-box">🔒 Se lasci l'app in sottofondo per più di un minuto si richiude da sola e chiede di nuovo il volto. Vale solo su <b>questo telefono</b>: sugli altri entri con la password.</div>`],
    ["🏆", "Tornei e ultime cose", `<p><b>Giostre</b> (i tornei): chiunque può crearne uno; entra solo chi accetta l'invito.</p>
      <p><b>💡 Cassetto delle idee</b>: nella Gilda puoi proporre un'idea o segnalare un problema. Lo legge lo sviluppatore e ti risponde lì.</p><p><b>Aspetto</b>: in Gilda › Impostazioni scegli il colore che preferisci, chiaro o scuro.</p>
      <div class="g-box">📖 Questa guida la ritrovi sempre in <b>Gilda › Guida all'app</b>.</div>`],
    ["📲", "Mettila nella schermata Home", `<p>Si apre come un'app vera, a tutto schermo.</p>
      <p><b>🍏 iPhone</b> · in <b>Safari</b></p><ol class="g-passi"><li>Apri il link dell'app.</li><li>Tocca <b>Condividi</b> (quadrato con la freccia).</li><li><b>Aggiungi alla schermata Home</b> › <b>Aggiungi</b>.</li></ol>
      <p><b>🤖 Android</b> · in <b>Chrome</b></p><ol class="g-passi"><li>Apri il link dell'app.</li><li>Tocca <b>⋮</b> in alto a destra.</li><li><b>Aggiungi a schermata Home</b> (o <b>Installa app</b>).</li></ol>
      <div class="g-box">🔗 Il link lo trovi in <b>Gilda › Impostazioni › Link dell'app</b>.${(S.data.members.find(m => m.user_id === uid()) || {}).avatar ? " Buon divertimento!" : " Ora scegli la tua mossa: senza non si entra!"}</div>`]];
  const senzaMossa = !((S.data.members.find(m => m.user_id === uid()) || {}).avatar);
  const foglio = k => { const [e, t, body] = P[k], ultima = k === P.length - 1;
    return `<div class="g-top"><span>Passo ${k + 1} di ${P.length}</span>${ultima || !guidaVista() ? "<span></span>" : `<button class="g-link" id="g-salta">Salta</button>`}</div>
    <div class="g-art g${k % 4}">${e === "logo" ? `<img src="icons/icon-512.png" alt="Ping Pong">` : `<span>${e}</span>`}</div><h2>${t}</h2><div class="g-body">${body}</div>
    <div class="g-dots">${P.map((_, q) => `<i class="${q === k ? "on" : ""}"></i>`).join("")}</div>
    <div class="g-nav">${k ? `<button class="btn" id="g-ind">Indietro</button>` : ""}<button class="btn pri" id="g-av">${ultima ? (senzaMossa ? "Scegli la tua mossa ›" : "Ho capito") : k === 0 ? "Iniziamo" : "Avanti"}</button></div>`; };
  const ultima = i === P.length - 1;
  // come nell'app del CdI: un foglio appoggiato in basso, sopra l'app sfocata; tutte le schede alte come la più alta
  let ov = $("#guida-ov"); if (!ov) { ov = document.createElement("div"); ov.id = "guida-ov"; document.body.appendChild(ov); }
  if (!S.guidaH || S.guidaW !== innerWidth) {
    const prova = document.createElement("div"); prova.className = "g-sheet g-misura"; document.body.appendChild(prova);
    S.guidaH = Math.max(...P.map((_, k) => { prova.innerHTML = foglio(k); return prova.scrollHeight; })); S.guidaW = innerWidth; prova.remove();
  }
  ov.innerHTML = `<div class="g-sheet" role="dialog" aria-label="Guida" style="height:min(${S.guidaH}px, 96dvh)">${foglio(i)}</div>`;
  ov.querySelector(".g-sheet").scrollTop = 0;
  const fine = () => { try { localStorage.setItem("pp-guida-" + uid(), "1"); if (!localStorage.getItem("pp-novita-" + uid())) localStorage.setItem("pp-novita-" + uid(), String(VERSIONE)); } catch (e) { } S.guida = null; ov.remove(); draw(); };
  $("#g-av").onclick = () => ultima ? fine() : viewGuida(i + 1);
  if ($("#g-ind")) $("#g-ind").onclick = () => viewGuida(i - 1);
  if ($("#g-salta")) $("#g-salta").onclick = fine;
}

/* ---------- mosse (avatar): una per giocatore nel gruppo, obbligatoria ---------- */
function gridAvatar() {
  const D = S.data, mio = (D.members.find(m => m.user_id === uid()) || {}).avatar, presi = {};
  D.members.forEach(m => { if (m.avatar && m.user_id !== uid() && m.status === "approved") presi[m.avatar] = m.display_name; });
  const SP = window.AVATAR_SPECIALI || {}, imp = (D.serie && D.serie.imp[uid()]) || {}, nomeImp = k => (IMPRESE.find(x => x[0] === k) || [, "", k])[2];
  const voce = ([k, a]) => { const chiuso = SP[k] && !imp[SP[k]] && mio !== k, no = presi[k] || chiuso;
    return `<button type="button" class="${mio === k ? "on" : ""}${presi[k] ? " preso" : ""}${SP[k] ? " speciale" : ""}${chiuso ? " chiuso" : ""}" ${no ? "disabled" : ""} data-avatar="${k}" aria-label="${esc(a.n)}"><i class="ic">${a.svg}${chiuso ? `<span class="lucchetto">🔒</span>` : ""}</i>${presi[k] ? `<span class="di-chi">${esc(presi[k])}</span>` : ""}<small>${esc(a.n)}${presi[k] ? `<em>già presa da <b>${esc(presi[k])}</b></em>` : chiuso ? `<em>impresa: ${esc(nomeImp(SP[k]))}</em>` : ""}</small></button>`; };
  const tutte = Object.entries(window.AVATARS || {});
  // le mosse normali, a coppie di nemiche giurate
  const AV = window.AVATARS || {};
  return `<div class="rivali">${RIVALI.filter(([x, y]) => AV[x] && AV[y]).map(([x, y, motto]) => `<div class="coppia"><h5>⚔️ ${esc(motto)}</h5><div class="avs due">${voce([x, AV[x]])}<b class="vs">VS</b>${voce([y, AV[y]])}</div></div>`).join("")}</div>
    <h4 class="avs-sp">✨ Mosse speciali <small>si sbloccano con le imprese</small></h4><div class="avs">${tutte.filter(([k]) => SP[k]).map(voce).join("")}</div>`;
}
// riga di un giocatore da scegliere: immagine, nome, livello e mossa
function rigaScelta(id, attr, on) {
  const D = S.data, p = D.players[id] || {}, L = livello(id), mossa = p.avatar && window.AVATARS && AVATARS[p.avatar] ? AVATARS[p.avatar].n : "";
  return `<div class="row tap scelta${on ? " on" : ""}" ${attr}>${av(p, 48)}<span class="n"><b>${esc(p.name || D.name(id))} ${lvBadge(id)}</b><em class="lvn">${L.ico} ${esc(L.nome)}</em>${mossa ? `<em>✦ ${esc(mossa)}</em>` : ""}</span>${on ? `<b class="chev" style="color:var(--accInk)">✓</b>` : `<b class="chev">›</b>`}</div>`;
}
function draw() {
  applicaSfondo();
  disegna();
  if (S.data && (S.guida != null || !guidaVista())) viewGuida(S.guida || 0);   // la guida al primo accesso (sopra l'app)
  else if (S.data) novitaDaMostrare();
}
function disegna() {
  S.risultatoT = false;   // il segnapunti del torneo viene disegnato fuori da qui: qualunque ridisegno lo chiude
  tabsBar();
  const D = S.data, P = D.players, g = D.group;
  const mioM = D.members.find(m => m.user_id === uid());
  if (mioM && mioM.status === "approved" && !mioM.avatar && window.AVATARS) {   // senza mossa non si entra: va scelta per prima cosa
    $("#tabs").hidden = true;
    $("#app").innerHTML = `<div class="top"><small>${esc(g.name)}</small><h1>${stemma("dash")}<span class="tt">Scegli la tua mossa</span></h1></div>
      <p class="hint" style="margin:0 18px 6px">È la tua immagine nel gruppo e la vedono tutti. Ognuno ha la sua: quelle già prese da altri non si possono scegliere. Potrai cambiarla quando vuoi da Gilda › Impostazioni › Profilo.</p>
      <div class="card">${gridAvatar()}</div>`;
    $$("[data-avatar]").forEach(b => b.onclick = () => { if (b.disabled) return; act(() => rpc("pp_set_avatar", { a: b.dataset.avatar }), "Mossa scelta: benvenuto!"); });
    return;
  }
  $("#tabs").hidden = false;
  const top = (t, small, back) => `<div class="top">${back ? `<button class="back" id="back">‹ ${esc(back)}</button>` : `<small>${esc(small || "")}</small>`}<h1>${stemma()}<span${/\p{Extended_Pictographic}/u.test(t) ? "" : ' class="tt"'}>${esc(t)}</span></h1></div>`;
  let h = "";
  const daGruppo = S.tab === "gruppo" && String(S.sub || "").startsWith("g:");
  const arch = S.tab === "classifica" && String(S.sub || "").startsWith("arch");
  const riga = (p, i) => `<div class="row"><span class="pos">${i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}</span>${av(P[p.id] || p)}<span class="n"><b>${esc(p.name)}</b><em>${p.w}V · ${p.l}P${p.w + p.l ? " · " + pct(p.w, p.w + p.l) + "%" : ""}</em></span><span class="pts">${p.elo}</span></div>`;
  if (S.tab === "dash") h = viewDash(top);
  else if (arch && S.sub === "arch") {   // archivio: elenco delle stagioni passate
    const anni = stagioniPassate(D);
    h = top("Archivio", "", "Classifica") + `<p class="hint" style="margin:0 18px 8px">Le classifiche si azzerano il 31 dicembre: qui restano quelle finali di ogni anno.</p>
      <div class="card">${anni.length ? anni.map(a => { const st = stagione(a), c = st.ranking[0];
        return `<div class="row tap" data-arch="${a}"><span class="pos">📜</span><span class="n"><b>Stagione ${a}</b><em>${c ? `🏆 ${esc(c.name)} · ` : ""}${st.partite + st.doppi} partite</em></span><b class="chev">›</b></div>`; }).join("")
        : `<p class="empty">Ancora nessuna stagione conclusa. La prima finisce il 31 dicembre ${ANNO()}.</p>`}</div>`;
  } else if (arch) {   // una stagione passata
    const st = stagione(+S.sub.slice(5)), pod = st.ranking.slice(0, 3);
    h = top(`Stagione ${st.anno}`, "", "Archivio") +
      (pod.length ? `<div class="card podio"><h3>Podio</h3>${pod.map((p, i) => `<div class="row"><span class="pos med">${["🥇", "🥈", "🥉"][i]}</span>${av(P[p.id] || p, 44)}<span class="n"><b>${esc(p.name)}</b><em>${p.elo} punti · ${p.w}V · ${p.l}P</em></span></div>`).join("")}</div>` : "") +
      `<div class="card"><h3>Classifica finale</h3>${st.ranking.length ? st.ranking.map(riga).join("") : `<p class="empty">Nessuna partita in singolo.</p>`}</div>` +
      (st.doppioRank.length ? `<div class="card"><h3>Classifica del doppio</h3>${st.doppioRank.map(riga).join("")}</div>` : "") +
      (st.tornei.length ? `<div class="card"><h3>Tornei</h3>${st.tornei.map(({ t, st: x }) => `<div class="kv"><span>${esc(t.name)}</span><b>${x.champion ? "🏆 " + esc(D.name(x.champion)) : "non concluso"}</b></div>`).join("")}</div>` : "") +
      `<p class="hint" style="text-align:center">${st.partite} partite in singolo${st.doppi ? ` e ${st.doppi} in doppio` : ""} nel ${st.anno}.</p>`;
  } else if ((S.tab === "classifica" && S.sub) || daGruppo) {   // scheda giocatore (dalla Classifica o da Gruppo › Statistiche giocatori)
    const p = P[daGruppo ? S.sub.slice(2) : S.sub]; if (!p) { S.sub = daGruppo ? "giocatori" : null; return draw(); }
    const n = p.w + p.l, others = D.ranking.filter(o => o.id !== p.id && p.h2h[o.id]);
    const L = livello(p.id);
    h = top(p.name, "", daGruppo ? "Giocatori" : S.daDash ? "Blasone" : "Classifica") + `<p class="hint" style="margin:-2px 18px 8px">Numeri della stagione ${D.anno}: si azzerano il 31 dicembre. Il livello invece resta.</p><div class="card"><div class="row" style="border:0;padding:0 0 10px">${av(p, 52)}<span class="n"><b>${lvBadge(p.id)} ${L.ico} ${esc(L.nome)}</b><em>${Math.round(L.xp)} punti esperienza${L.prossimo ? ` · mancano ${Math.ceil(L.manca)} per «${esc(L.prossimo)}»` : " · livello massimo"}</em></span></div>
      <div class="bar"><i style="width:${L.perc}%"></i></div></div>${bioMossa(p.id)}<div class="card"><div class="big"><div><b>${pct(p.w, n)}%</b><span>partite vinte</span></div><div><b>${p.ns ? pct(p.sw, p.sw + p.sl) + "%" : "—"}</b><span>set vinti</span></div><div><b>${p.ns ? pct(p.pw, p.pw + p.pl) + "%" : "—"}</b><span>punti vinti</span></div></div>
      ${p.ns < n ? `<p class="hint" style="margin:8px 0 0">Set e punti contano solo ${p.ns === 1 ? "la partita" : "le " + p.ns + " partite"} con il punteggio; ${n - p.ns === 1 ? "l'altra vale" : "le altre " + (n - p.ns) + " valgono"} solo come vittoria o sconfitta.</p>` : ""}
      <div class="kv" style="margin-top:10px"><span>Punteggio</span><b>${fuoriCl(p) ? FUORI : p.elo}${p.delta ? ` <small class="${p.delta > 0 ? "up" : "dn"}">${p.delta > 0 ? "▲" : "▼"} ${Math.abs(p.delta)}</small>` : ""}</b></div>
      <div class="kv"><span>Partite</span><b>${p.w} vinte · ${p.l} perse</b></div>
      ${p.dw + p.dl ? `<div class="kv"><span>In doppio</span><b>${p.dw} vinte · ${p.dl} perse</b></div>` : ""}
      <div class="kv"><span>Ultime ${Math.min(6, p.form.length)}</span><span class="form">${p.form.slice(-6).map(f => `<span class="${f}">${f === "W" ? "V" : "P"}</span>`).join("") || "—"}</span></div>
      <div class="kv"><span>Serie migliore</span><b>${p.best ? p.best + (p.best === 1 ? " vittoria" : " vittorie") : "—"}</b></div>
      <div class="kv"><span>Set decisivi</span><b>${p.dec[1] ? `${p.dec[0]} su ${p.dec[1]} vinti` : "—"}</b></div>
      <div class="kv"><span>Tornei</span><b>${p.tw || p.tf ? [p.tw ? `${p.tw} vint${p.tw === 1 ? "o" : "i"}` : "", p.tf ? `${p.tf} final${p.tf === 1 ? "e" : "i"}` : ""].filter(Boolean).join(" · ") : "—"}</b></div></div>
      ${(() => { const Sr = D.serie, n = Sr.cur[p.id] || 0, sg = segnoSerie(p.id), im = Sr.imp[p.id] || {}, fatte = IMPRESE.filter(x => im[x[0]]).length;
        return `<div class="card"><h3>🏅 Imprese <small style="color:var(--muted);font-weight:500">${fatte} di ${IMPRESE.length}</small></h3>
          ${n >= 2 || Sr.campione === p.id ? `<div class="kv"><span>Serie in corso</span><b>${sg ? sg[1] + " " + esc(sg[2]) + " · " : ""}${n} vittorie di fila</b></div>${taglia(n) ? `<div class="kv"><span>Taglia sulla testa</span><b>💰 ${taglia(n)} esperienza a chi lo ferma</b></div>` : ""}${Sr.campione === p.id ? `<div class="kv"><span>Campione del mese</span><b>👑 ${new Date(Sr.scorso + "-15").toLocaleDateString("it-IT", { month: "long", year: "numeric" })}</b></div>` : ""}` : ""}
          ${p.bonus ? `<div class="kv"><span>Bonus serie in classifica</span><b>+${p.bonus} punti</b></div>` : ""}
          ${grigliaImprese(p.id)}<p class="hint" style="margin:10px 0 0;text-align:center">Tocca un'impresa per leggere la sua leggenda.</p></div>`; })()}
      ${sfottoScheda(p.id)}
      ${(() => { const mo = mossaDi(p.id), ne = mo && nemica(mo.k); if (!ne) return "";
        const chi = D.members.find(x => x.avatar === ne.a && x.status === "approved"), nT = (D.trofei || {})[p.id] || 0;
        return `<div class="card"><h3>⚔️ Rivalità</h3><p class="hint" style="margin-top:0">${esc(ne.motto)}</p>
          <div class="kv"><span>Mossa</span><b>✦ ${esc(mo.n)}</b></div><div class="kv"><span>Nemica giurata</span><b>✦ ${esc(AVATARS[ne.a].n)}${chi ? ` · di ${esc(chi.display_name)}` : " · non la usa nessuno"}</b></div>
          <div class="kv"><span>Trofei rivalità</span><b>${nT ? "🏆".repeat(Math.min(nT, 5)) + (nT > 5 ? ` ×${nT}` : "") : "nessuno, per ora"}</b></div></div>`; })()}
      <div class="card"><h3>Testa a testa</h3>${others.map(o => { const [a, b] = p.h2h[o.id]; return `<div class="kv"><span>vs ${esc(o.name)}</span><b>${a}–${b}</b></div><div class="bar"><i style="width:${pct(a, a + b)}%"></i></div>`; }).join("") || `<p class="empty">Ancora nessuna partita.</p>`}</div>
      <div class="card"><h3>Ultime partite</h3>${matchList(D.tutte.filter(m => m.status === "confirmed" && gioc(m).includes(p.id)).slice(-8).reverse())}</div>`;
    const mm = D.members.find(x => x.user_id === p.id);
    if (daGruppo && D.isAdmin && p.id !== uid() && mm) h += `<div class="card"><h3>Amministrazione</h3>
        <button class="btn wide" style="margin:0 0 10px;width:100%" data-pw="${p.id}">Codice per una nuova password</button>
        <button class="btn wide" style="margin:0 0 10px;width:100%" data-adm="${p.id}|${mm.role === "admin" ? "player" : "admin"}">${mm.role === "admin" ? "Togli da amministratore" : "Rendi amministratore"}</button>
        <button class="btn danger wide" style="margin:0;width:100%" data-rem="${p.id}">Togli dal gruppo</button></div>`;
  } else if (S.tab === "classifica") {
    const dop = S.vista === "doppio" && D.doppi.length, mia = !dop && S.vista === "mia" && D.mine, tuttiR = dop ? D.doppioRank : mia ? D.mine.ranking : D.ranking,
      R = tuttiR.filter(p => !fuoriCl(p)), fuori = tuttiR.filter(fuoriCl).sort((a, b) => a.name.localeCompare(b.name));
    const passate = stagioniPassate(D), vuota = !D.ranking.some(p => p.w + p.l), PS = premiSettimana();
    h = top("Albo della Gloria", `${g.name} · stagione ${D.anno}`) + sezCron() +
      (vuota && passate.length ? `<p class="hint" style="margin:0 18px 8px">🎉 Nuova stagione: si riparte tutti da 1000. La classifica del ${passate[0]} è nell'Archivio.</p>` : "") +
      (D.mine || D.doppi.length ? `<div class="seg" id="c-vista" style="margin:0 14px 4px"><button data-v="generale" class="${mia || dop ? "" : "on"}">Generale</button>${D.mine ? `<button data-v="mia" class="${mia ? "on" : ""}">Dal mio ingresso</button>` : ""}${D.doppi.length ? `<button data-v="doppio" class="${dop ? "on" : ""}">Doppio</button>` : ""}</div>
        <p class="hint" style="margin:6px 18px 0">${dop ? "Solo le partite in doppio: la coppia vale la media dei due, e i compagni prendono gli stessi punti." : mia ? `Conta solo le partite in singolo dal ${dlab(D.mine.dal)}, da quando fai parte del gruppo.` : "Conta tutte le partite in singolo del gruppo."}</p>` : "") +
      podioClassifica(R) + `<div class="card"${R.length && R.length <= nPodio(R) ? " hidden" : ""}>${!R.length ? `<p class="empty">${dop ? "Ancora nessun doppio." : "Ancora nessuno in classifica: si entra con la prima partita in singolo."}</p>` : ""}${R.map((p, i) => i < nPodio(R) ? "" : `<div class="row tap" data-p="${p.id}"><span class="pos">${i + 1}</span>${av(p)}<span class="n"><b>${esc(p.name)} ${(PS.icone[p.id] || []).join("")} ${lvBadge(p.id)}</b><em class="lvn">${livello(p.id).ico} ${esc(livello(p.id).nome)}</em><em>${p.w}V · ${p.l}P${p.w + p.l ? " · " + pct(p.w, p.w + p.l) + "%" : ""}</em></span>
        <span class="pts">${p.elo}${p.delta ? `<small class="${p.delta > 0 ? "up" : "dn"}">${p.delta > 0 ? "▲" : "▼"} ${Math.abs(p.delta)}</small>` : ""}</span></div>`).join("")}</div>
      ${fuori.length ? `<div class="card fuori"><h3>${FUORI}</h3><p class="hint" style="margin:0 0 4px">Entrano in classifica con la prima partita in singolo${mia ? " dal tuo ingresso" : ""}.</p>${fuori.map(p => `<div class="row tap" data-p="${p.id}"><span class="pos">–</span>${av(p)}<span class="n"><b>${esc(p.name)} ${lvBadge(p.id)}</b><em class="lvn">${livello(p.id).ico} ${esc(livello(p.id).nome)}</em></span><b class="chev">›</b></div>`).join("")}</div>` : ""}
      ${PS.premi.length ? `<div class="card premi"><h3>🏅 Premi della settimana <small>${dlab(PS.da)} – ${dlab(PS.a)}</small></h3>${PS.premi.map(x => `<div class="row"><span class="pos" style="font-size:22px">${x.ico}</span>${av(P[x.id], 34)}<span class="n"><b>${esc(x.nome)}</b><em>${esc(D.name(x.id))} · ${esc(x.perche)}</em></span></div>`).join("")}
        <p class="hint" style="margin:8px 0 0">Premi per ridere, non cambiano i punti. 🧥 = ha preso un cappotto (un set con 2 punti o meno, 4 nei set a 21) negli ultimi 7 giorni, 🔨 = l'ha dato, 🗿 = tre sconfitte di fila, 🥣 = sotto i 900 punti.</p></div>` : ""}
      <div class="card"><div class="row tap" data-arch="" style="border:0;padding:2px 0"><span class="pos">📜</span><span class="n"><b>Archivio delle stagioni</b><em>${passate.length ? `Classifiche finali: ${passate.join(", ")}` : `La stagione ${D.anno} si chiude il 31 dicembre`}</em></span><b class="chev">›</b></div></div>
      ${D.daFare ? `<button class="btn pri wide" id="go-conf">${D.daFare === 1 ? (D.toFix.length ? "1 correzione da confermare" : "1 partita da confermare") : D.daFare + " cose da confermare"}</button>` : ""}
      <div class="card"><h3>Ultime partite</h3>${matchList(D.tutte.filter(m => m.status !== "rejected").slice(-5).reverse())}</div>
      <p class="hint" style="text-align:center">Ogni anno la classifica riparte da capo: il punteggio parte da 1000 e sale o scende a ogni partita, di più se batti chi sta sopra di te. Una partita al meglio dei 3 set vale una volta e mezza una da 1 set, sia per la classifica sia per l'esperienza. Il livello sale con l'esperienza: in una partita da 3 set 10 punti se la giochi, 30 se la vinci; in doppio vale la metà.</p>`;
  } else if (S.tab === "partite" && S.sub === "diario") {   // giornale delle cronache
    const conf = D.tutte.filter(m => m.status === "confirmed").reverse().slice(0, 40), sett = {};
    conf.forEach(m => { const d = new Date(m.played_on), l = new Date(d); l.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const k = l.toISOString().slice(0, 10); (sett[k] = sett[k] || []).push(m); });
    h = top("Diario della taverna", g.name) + sezCron() + `<p class="hint" style="margin:0 18px 6px">Le gesta delle partite, settimana per settimana.</p>` +
      (Object.entries(sett).map(([k, ms]) => `<div class="card"><h3>Settimana del ${dlab(k)}</h3>${ms.map(m => `<div class="diario tap" data-mid="${m.id}"><small>${dlab(m.played_on)} · ${esc(lato(m, 1))} ${m.sets.length ? `${m.sets.filter(([x, y]) => x > y).length}–${m.sets.filter(([x, y]) => x < y).length}` : "–"} ${esc(lato(m, 2))}</small><p>${esc(cronaca(m))}</p>${reazioniHtml(m, false)}</div>`).join("")}</div>`).join("") || `<div class="card"><p class="empty">Ancora nessuna partita confermata.</p></div>`);
  } else if (S.tab === "partite" && S.sub) {   // dettaglio di una partita, oppure la sua correzione
    const edit = S.sub.startsWith("edit:"), m = D.tutte.find(x => x.id === (edit ? S.sub.slice(5) : S.sub));
    if (!m) { S.sub = null; return draw(); }
    const gioca = gioc(m).includes(uid()), pend = m.status === "pending";
    const puoCorr = gioca, puoDel = gioca && (m.diretta ? miaFresca(m) : pend && m.contestata_da !== uid());
    const puoConf = D.toConfirm.includes(m);
    if (edit && puoCorr) h = top(contestabile(m) ? "Contesta" : "Correggi", "", "Partita") + newMatchForm({ a: m.p1, b: m.p2, a2: m.a2, b2: m.b2, tour: m.tournament_id, edit: m });
    else h = top("Partita", "", S.ritorno === "diario" ? "Diario" : S.ritorno === "dash" ? "Blasone" : "Cronache") + `<div class="card">${matchRow(m)}
        <p class="hint" style="margin:10px 0 0">${m.status === "annullata" ? `🚫 <b>Annullata dall'amministratore</b>${m.annullata_da ? ` (${esc(D.name(m.annullata_da))})` : ""}: «${esc(m.annullata_motivo || "")}». Non conta in classifica.` : pend && m.diretta ? "🔎 È di più di 7 giorni fa: conta quando l'approva l'amministratore." : pend && m.non_giocata ? `⚖️ Contestata: per <b>${esc(D.name(m.contestata_da))}</b> non si è mai giocata. Non conta in classifica finché non decidono gli altri giocatori o l'amministratore.` : pend ? `${m.contestata_da ? `⚖️ Contestata da <b>${esc(D.name(m.contestata_da))}</b>: non conta in classifica finché il punteggio non lo confermano tutti. ` : ""}${gioc(m).every(x => (m.conferme || []).includes(x)) ? "Confermata dai giocatori" : `In attesa di conferma: ${mancano(m.conferme, m)}`}.${m.serve_admin && !m.admin_ok ? " 🔎 È di più di 7 giorni fa: serve anche l'ok dell'amministratore." : ""}` : m.diretta ? `Conta in classifica${m.doppio ? " del doppio" : ""}.${contestabile(m) ? " Il punteggio è sbagliato? Contestala." : miaFresca(m) ? " Puoi correggerla o eliminarla entro 24 ore da quando l'hai inserita." : ""}` : (m.doppio ? "Confermata da tutti: conta nella classifica del doppio." : "Confermata da tutti e due: conta in classifica.")}</p>
        <p class="hint" style="margin:6px 0 0">✍️ Inserita da <b>${esc(D.name(m.created_by))}</b>${m.created_at ? ` il ${dlab(String(m.created_at).slice(0, 10))} alle ${new Date(m.created_at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}` : ""}${m.serve_admin && m.admin_ok ? ` · approvata da ${esc(D.name(m.admin_ok))}` : ""}.</p>
        ${m.proposta ? propostaBox(m, D.toFix.includes(m)) : ""}</div>
      ${m.status === "confirmed" && perdenti(m).every(sfottoOk) ? `<div class="card"><h3>Reazioni</h3>${reazioniHtml(m, true)}</div>` : ""}
      ${puoConf ? `<div class="btns" style="margin:0 14px"><button class="btn ok" data-ok="${m.id}">Confermo</button><button class="btn no" data-ko="${m.id}">Non è andata così</button></div>` : ""}
      ${D.maiGiocate.includes(m) ? `<div style="margin:0 14px">${btnMai(m)}</div>` : ""}
      ${pend && m.non_giocata && m.contestata_da === uid() ? `<button class="btn wide" data-ok="${m.id}">Ho sbagliato: si è giocata, confermo</button>` : ""}
      ${D.isAdmin && pend && m.serve_admin && !m.admin_ok ? `<div class="card"><h3>🔎 Da approvare</h3><p class="hint" style="margin-top:0">La partita ha una data di più di 7 giorni fa: conta solo se l'approvi.</p><div class="btns"><button class="btn ok" data-apv="${m.id}">Approva</button><button class="btn no" data-apn="${m.id}">Rifiuta</button></div></div>` : ""}
      ${puoCorr && m.status !== "annullata" ? `<button class="btn wide" id="m-edit">${contestabile(m) ? "⚖️ Contesta il punteggio" : m.proposta ? "Cambia la correzione" : "Correggi"}</button>` : ""}
      ${puoDel ? `<button class="btn danger wide" data-del="${m.id}">Elimina</button>` : ""}
      ${D.isAdmin && (m.status === "confirmed" || pend && m.contestata_da) ? `<button class="btn danger wide" data-annulla="${m.id}">🚫 Annulla partita (amministratore)</button>` : ""}
      ${!puoCorr && !puoDel ? `<p class="hint" style="text-align:center">La possono correggere solo i giocatori che l'hanno giocata.</p>` : ""}`;
  } else if (S.tab === "partite") {
    const mine = D.toConfirm, pend = D.tutte.filter(m => m.status === "pending" && !mine.includes(m) && !D.daApprovare.includes(m) && !D.maiGiocate.includes(m)), conf = D.tutte.filter(m => m.status === "confirmed").reverse();
    h = top("Cronache", g.name) + sezCron() + (mine.length || D.toFix.length || D.maiGiocate.length ? `<div class="card"><h3>Da confermare</h3>${mine.length >= 2 ? `<button class="btn ok wide" id="conf-tutte" style="margin:0 0 10px;width:100%">✅ Confermo tutte (${mine.length})</button>` : ""}${raggruppa(mine).map(m => m.lotto ? lottoBox(m, true) : matchRow(m, `<div class="btns"><button class="btn ok sm" data-ok="${m.id}">Confermo</button><button class="btn no sm" data-ko="${m.id}">Non è andata così</button></div>`)).join("")}
      ${D.maiGiocate.map(m => matchRow(m, `<p class="hint" style="margin:4px 0">⚖️ Per ${esc(D.name(m.contestata_da))} non si è mai giocata.</p>${btnMai(m)}`)).join("")}
      ${D.toFix.map(m => matchRow(m, propostaBox(m, true))).join("")}</div>` : "") +
      (D.daApprovare.length ? `<div class="card"><h3>🔎 Da approvare</h3><p class="hint" style="margin-top:0">Partite con data di più di 7 giorni fa: contano solo con il tuo ok.</p>${D.daApprovare.map(m => matchRow(m, `<div class="btns"><button class="btn ok sm" data-apv="${m.id}">Approva</button><button class="btn no sm" data-apn="${m.id}">Rifiuta</button></div>`, true)).join("")}</div>` : "") +
      (pend.length ? `<div class="card"><h3>In attesa di conferma</h3>${raggruppa(pend).map(m => m.lotto ? lottoBox(m, false) : matchRow(m, "", true)).join("")}</div>` : "") +
      `<div class="card"><h3>Giocate</h3>${conf.length ? conf.map(m => matchRow(m, btnContesta(m), true)).join("") : `<p class="empty">Ancora nessuna partita.</p>`}</div>` +
      (D.tutte.some(m => m.status === "annullata") ? `<div class="card annullate"><h3>🚫 Annullate</h3>${D.tutte.filter(m => m.status === "annullata").reverse().map(m => matchRow(m, `<p class="hint" style="margin:4px 0 0">Motivo: ${esc(m.annullata_motivo || "")}</p>`, true)).join("")}</div>` : "") +
      `<p class="hint" style="text-align:center">Le partite contano subito. Se un punteggio è sbagliato, chi ha giocato può contestarlo: allora vale quando lo confermano tutti.</p>`;
  } else if (S.tab === "nuova" && !S.scelta) {   // prima si sceglie con chi si gioca
    const altri = D.ranking.filter(p => p.id !== uid()), dop = S.doppio && D.ranking.length >= 4, pd = S.pickD;
    const tipo = `<div class="seg" id="m-tipo" style="margin:0 14px 10px"><button data-tipo="s" class="${dop ? "" : "on"}">Singolo</button><button data-tipo="d" class="${dop ? "on" : ""}">Doppio</button></div>`;
    if (!dop) h = top("Nuovo duello", g.name) + tipo +
      `<div class="card squadre"><div class="sq"><small>Tu</small><div>${av(P[uid()], 34)}</div><span><b>${esc(D.name(uid()))}</b></span></div>
        <div class="vs">VS</div>
        <div class="sq attiva"><small>Avversario</small><div><span class="av vuoto">?</span></div><span><i>da scegliere</i></span></div></div>
      <h3 class="passo">Scegli il tuo avversario</h3><div class="card">${altri.map(p => rigaScelta(p.id, `data-pick="${p.id}"`)).join("") || `<p class="empty">Serve almeno un altro giocatore nel gruppo.</p>`}</div>`;
    else {
      // doppio in due passi: 1) il tuo compagno  2) la squadra avversaria
      const avv = (pd && pd.avv) || [], passo2 = pd && pd.a2;
      const nomeO = id => id ? `<b>${esc(D.name(id))}</b>` : `<i>?</i>`;
      const squadre = `<div class="card squadre"><div class="sq${passo2 ? "" : " attiva"}"><small>La tua squadra</small><div>${av(P[uid()], 34)}${passo2 ? av(P[pd.a2], 34) : `<span class="av vuoto">?</span>`}</div><span><b>Tu</b> + ${passo2 ? nomeO(pd.a2) : "<i>compagno</i>"}</span></div>
        <div class="vs">VS</div>
        <div class="sq${passo2 ? " attiva" : ""}"><small>Squadra avversaria</small><div>${[0, 1].map(i => avv[i] ? av(P[avv[i]], 34) : `<span class="av vuoto">?</span>`).join("")}</div><span>${avv.length ? avv.map(id => nomeO(id)).join(" + ") : "<i>da scegliere</i>"}</span></div></div>`;
      h = top("Nuovo duello", g.name) + tipo + squadre + (!passo2
        ? `<h3 class="passo">1 · Scegli il tuo compagno</h3><div class="card">${altri.map(p => rigaScelta(p.id, `data-comp="${p.id}"`)).join("")}</div>`
        : `<h3 class="passo">2 · Scegli la squadra avversaria <span>${avv.length}/2</span></h3><button class="btn wide" id="m-cambia-comp" style="margin:0 14px 4px;width:calc(100% - 28px)">‹ Cambia compagno</button>
          <div class="card">${altri.filter(p => p.id !== pd.a2).map(p => rigaScelta(p.id, `data-avv="${p.id}"`, avv.includes(p.id))).join("")}</div>`);
    }
  } else if (S.tab === "nuova") {
    h = top("Nuovo duello", g.name) + `<button class="btn wide" id="m-ricomincia" style="margin-top:0">‹ Cambia giocatori</button>` + newMatchForm();
  } else if (S.tab === "tornei" && S.sub === "new") {
    h = top("Nuova giostra", "", "Giostre") + `<div class="card"><label class="f"><span>Nome</span><input id="t-n" maxlength="60" placeholder="es. Torneo di Natale"></label>
      <label class="f"><span>Formula</span><div class="seg" id="t-k"><button data-k="girone" class="on">Girone all'italiana</button><button data-k="eliminazione">Eliminazione diretta</button></div></label>
      <label class="f"><span>Set a</span><div class="seg" id="t-pt">${[21, 11].map(n => `<button type="button" data-pt="${n}" class="${n === ptMemo() ? "on" : ""}">${n} punti</button>`).join("")}</div></label>
      <label class="f"><span>Partite al meglio dei</span><div class="seg" id="t-bo">${[1, 3].map(n => `<button type="button" data-bo="${n}" class="${n === setMemo() ? "on" : ""}">${n} set</button>`).join("")}</div></label>
      <label class="f"><span>💰 Premio in denaro</span><div class="seg" id="t-pr"><button type="button" data-pr="0" class="on">No</button><button type="button" data-pr="1">Sì</button></div></label>
      <div id="t-pr-box" hidden><label class="f"><span>Quota per entrare</span><div class="seg" id="t-q">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-q="${n}" class="${n === 2 ? "on" : ""}">${n} €</button>`).join("")}</div></label>
        <div class="premio" id="t-pr-an"></div><p class="hint" style="margin:8px 0 0">Calcolato se accettano tutti gli invitati. ${NOTA_PREMIO}</p></div>
      <h3 style="margin-top:14px">Chi inviti</h3>${D.ranking.map(p => `<label class="chk"><input type="checkbox" value="${p.id}" checked>${av(p, 30)}<span>${esc(p.name)}${p.id === uid() ? " (tu)" : ""}</span></label>`).join("")}
      <p class="hint">Gli invitati entrano nel torneo solo se confermano (tu, se ti inviti, sei già dentro). Quando hanno risposto, avvii il torneo con chi ha detto sì. Nell'eliminazione diretta il tabellone si fa all'avvio, in base alla classifica: i più forti si incontrano il più tardi possibile.</p><p class="err" id="t-err"></p></div>
      <button class="btn pri wide" id="t-go">Crea e manda gli inviti</button>`;
  } else if (S.tab === "tornei" && S.sub && (D.tournaments.find(x => x.id === S.sub) || {}).status === "iscrizioni") {   // iscrizioni aperte
    const t = D.tournaments.find(x => x.id === S.sub), isc = t.iscritti || [], rif = t.rifiutati || [], capo = D.isAdmin || t.created_by === uid();
    const stato = p => isc.includes(p) ? `<span class="badge ok">partecipa</span>` : rif.includes(p) ? `<span class="badge no">non partecipa</span>` : `<span class="badge">in attesa</span>`;
    h = top(t.name, "", "Giostre") + `<div class="card"><div class="kv"><span>${t.kind === "girone" ? "Girone all'italiana" : "Eliminazione diretta"} · al meglio dei ${t.best_of} · set a ${t.punti || 11}</span><b>iscrizioni aperte</b></div>
        <p class="hint" style="margin:6px 0 0">Creato da ${esc(D.name(t.created_by))}. Entra solo chi conferma.</p></div>
      ${t.quota ? `<div class="card premio"><h3>💰 Premio in denaro</h3><div class="kv" style="border:0"><span>Quota per entrare</span><b>${t.quota} €</b></div>${premioHtml(t.quota, isc.length, t.kind)}<p class="hint" style="margin:8px 0 0">${montepremi(t.quota, isc.length, t.kind) ? "Con chi ha confermato finora: cresce a ogni iscritto. " : ""}${NOTA_PREMIO}</p>
        ${capo ? `<button class="btn sm" id="t-nopr" style="margin-top:10px">Togli il premio</button>` : ""}</div>` : ""}
      ${t.players.includes(uid()) ? `<div class="card"><h3>${isc.includes(uid()) ? "Partecipi" : rif.includes(uid()) ? "Hai detto di no" : "Sei invitato"}</h3><div class="btns">
        ${isc.includes(uid()) ? "" : `<button class="btn ok" data-tsi="${t.id}">Partecipo${t.quota ? ` · ${t.quota} €` : ""}</button>`}${rif.includes(uid()) ? "" : `<button class="btn no" data-tno="${t.id}">${isc.includes(uid()) ? "Non partecipo più" : "No grazie"}</button>`}</div></div>` : ""}
      <div class="card"><h3>Invitati (${isc.length} su ${t.players.length} confermati)</h3>${t.players.map(p => `<div class="row">${av(P[p] || { name: D.name(p), color: "#888" })}<span class="n"><b>${esc(D.name(p))}${p === uid() ? " (tu)" : ""}</b></span>${stato(p)}</div>`).join("")}</div>
      ${capo ? `<button class="btn pri wide" id="t-avvia" ${isc.length < (t.quota ? minPremio(t.kind) : 2) ? "disabled" : ""}>${isc.length < (t.quota ? minPremio(t.kind) : 2) ? `Servono almeno ${t.quota ? minPremio(t.kind) : 2} iscritti per avviarlo` : `Avvia il torneo con ${isc.length} giocatori`}</button>
        ${D.isAdmin ? `<button class="btn danger wide" id="t-del">Elimina torneo</button>` : ""}` : `${D.isAdmin ? `<button class="btn danger wide" id="t-del">Elimina torneo</button>` : ""}<p class="hint" style="text-align:center">Lo avvia ${esc(D.name(t.created_by))} quando hanno risposto tutti.</p>`}`;
  } else if (S.tab === "tornei" && S.sub) {
    const t = D.tournaments.find(x => x.id === S.sub); if (!t) { S.sub = null; return draw(); }
    const st = tourState(t), partecipo = t.players.includes(uid());
    h = top(t.name, "", "Giostre") + (t.status === "in_corso" && !partecipo ? `<p class="hint" style="margin:0 18px 8px">👀 Stai guardando da osservatore: segnano e chiudono le partite solo i giocatori del torneo.</p>` : "") + `<div class="card"><div class="kv"><span>${t.kind === "girone" ? "Girone all'italiana" : "Eliminazione diretta"} · al meglio dei ${t.best_of} · set a ${t.punti || 11}</span><b>${st.champion ? "🏆 " + esc(D.name(st.champion)) : t.status === "concluso" ? "concluso" : "in corso"}</b></div></div>`;
    if (st.champion) h += festaTorneo(t, st);
    if (t.quota) h += `<div class="card premio"><h3>💰 ${st.champion ? "Chi vince cosa" : "Montepremi"}</h3>${premioHtml(t.quota, t.players.length, t.kind, st.champion ? podioTorneo(t, st) : null)}<p class="hint" style="margin:8px 0 0">${NOTA_PREMIO}</p></div>`;
    if (t.kind === "girone") {
      h += `<div class="card"><h3>Classifica del girone</h3><table class="st"><tr><th></th><th>Giocatore</th><th>G</th><th>V</th><th>Set</th><th>Punti</th></tr>${st.rows.map((r, i) =>
        `<tr><td>${i + 1}</td><td>${esc(D.name(r.id))}</td><td>${r.g}</td><td><b>${r.w}</b></td><td>${r.sd > 0 ? "+" : ""}${r.sd}</td><td>${r.pd > 0 ? "+" : ""}${r.pd}</td></tr>`).join("")}</table>
        <p class="hint" style="margin-top:8px">${st.done} partite giocate su ${st.total}. A pari vittorie contano la differenza set e poi quella punti.</p></div>
        ${st.open.length ? `<div class="card"><h3>Da giocare</h3>${st.open.map(o => `<div class="row${partecipo ? " tap" : ""}" ${partecipo ? `data-play="${o.a}|${o.b}|${o.key}"` : ""}><span class="n"><b>${esc(D.name(o.a))} – ${esc(D.name(o.b))}</b></span><span class="badge">${(pz => pz ? `In corso ${pz[0]}–${pz[1]}` : partecipo ? "Segna" : "Da giocare")(parziale(t.id, o.key))}</span></div>`).join("")}</div>` : ""}`;
    } else {
      const names = ["Finale", "Semifinali", "Quarti", "Ottavi", "Sedicesimi"];
      // ogni turno nella sua bolla (Ottavi, Quarti, Semifinali, Finale), una sotto l'altra: si adatta alle partite che contiene
      h += st.rounds.map((rd, r) => {
        const bye = rd.filter(m => !m.wait && !(m.a && m.b) && (m.a || m.b)), vere = rd.filter(m => !bye.includes(m));
        const nome = names[st.rounds.length - 1 - r] || "Turno " + (r + 1), fin = r === st.rounds.length - 1;
        const fatte = vere.filter(m => m.win).length;
        const pl = (m, id, w) => `<div class="${w ? "w" : ""}"><span>${id ? esc(D.name(id)) : "da decidere"}</span><span>${m.match && m.match.sets.length ? (id === m.match.p1 ? m.match.sets.filter(([x, y]) => x > y).length : m.match.sets.filter(([x, y]) => y > x).length) : ""}</span></div>`;
        return `<div class="card turno${fin ? " finale" : ""}"><h3>${fin ? "🏆 " : ""}${nome}<small>${vere.length ? `${fatte} su ${vere.length} ${vere.length === 1 ? "giocata" : "giocate"}` : ""}</small></h3>
          <div class="rd">${vere.map(m => { const canPlay = m.a && m.b && !m.win && !m.wait && !m.pend && partecipo;
            return `<div class="m2 ${canPlay ? "tap" : ""}" ${canPlay ? `data-play="${m.a}|${m.b}|${m.key}"` : ""}>${pl(m, m.a, m.win && m.win === m.a)}${pl(m, m.b, m.win && m.win === m.b)}${m.pend ? `<span class="pend">risultato da confermare</span>` : !partecipo && m.a && m.b && !m.win && parziale(t.id, m.key) ? `<span class="pend">in corso ${parziale(t.id, m.key).join("–")}</span>` : canPlay && parziale(t.id, m.key) ? `<span class="pend">in corso ${parziale(t.id, m.key).join("–")} · tocca per continuare</span>` : canPlay ? `<span class="pend">tocca per segnare il risultato</span>` : ""}</div>`; }).join("")}</div>
          ${bye.length ? `<p class="hint" style="margin:8px 0 0">Passa${bye.length > 1 ? "no" : ""} direttamente al turno dopo: ${bye.map(m => esc(D.name(m.a || m.b))).join(", ")}</p>` : ""}</div>`; }).join("");
    }
    const chiude = t.status !== "concluso" && (D.isAdmin || t.created_by === uid() || partecipo);
    if (chiude || D.isAdmin) h += `<div class="card">${chiude && !st.champion ? `<p class="hint" style="margin:0 0 8px">Il torneo si può concludere quando tutte le partite sono finite.</p>` : ""}<div class="btns">${chiude ? `<button class="btn" id="t-close" ${st.champion ? "" : "disabled"}>Segna come concluso</button>` : ""}${D.isAdmin && t.status === "concluso" ? `<button class="btn" id="t-open">Riapri</button>` : ""}${D.isAdmin ? `<button class="btn danger" id="t-del">Elimina torneo</button>` : ""}</div>
      ${D.isAdmin ? `<p class="hint" style="margin:8px 0 0">Riaprire ed eliminare un torneo può farlo solo l'amministratore.</p>` : ""}</div>`;
  } else if (S.tab === "tornei") {
    h = top("Giostre", g.name) + (D.invitiT.length ? `<div class="card"><h3>Ti hanno invitato</h3>${D.invitiT.map(t => `<div class="match"><div class="l1 tap" data-t="${t.id}"><span><b>${esc(t.name)}</b></span><b class="chev">›</b></div>
        <div class="l2"><span>${t.kind === "girone" ? "Girone" : "Eliminazione diretta"} · invito di ${esc(D.name(t.created_by))}${t.quota ? ` · 💰 quota ${t.quota} €` : ""}</span></div>
        <div class="btns"><button class="btn ok sm" data-tsi="${t.id}">Partecipo${t.quota ? ` · ${t.quota} €` : ""}</button><button class="btn no sm" data-tno="${t.id}">No grazie</button></div></div>`).join("")}</div>` : "") +
      `<button class="btn pri wide" id="t-new">+ Nuovo torneo</button>` +
      `<div class="card">${D.tournaments.length ? D.tournaments.map(t => { const isc = t.status === "iscrizioni", st = isc ? {} : tourState(t);
        return `<div class="row tap" data-t="${t.id}"><span class="n"><b>${esc(t.name)}</b><em>${t.kind === "girone" ? "Girone" : "Eliminazione diretta"} · ${isc ? `${(t.iscritti || []).length} su ${t.players.length} confermati` : t.players.length + " giocatori"}${t.quota ? ` · 💰 ${isc ? `quota ${t.quota} €` : t.quota * t.players.length + " €"}` : ""} · ${dlab(t.created_at.slice(0, 10))}</em></span>
          <span class="badge">${isc ? "iscrizioni" : st.champion ? "🏆 " + esc(D.name(st.champion)) : t.status === "concluso" ? "concluso" : "in corso"}</span></div>`; }).join("")
        : `<p class="empty">Nessun torneo. Creane uno con il tasto qui sopra.</p>`}</div>`;
  } else if (S.tab === "gruppo" && S.sub === "idee") {   // cassetto delle idee
    const dev = S.dev && S.dev.sviluppatore, idee = S.idee || [], mie = idee.filter(x => x.user_id === uid()), altre = idee.filter(x => x.user_id !== uid());
    const badge = st => `<span class="badge st-${st}">${IDEA_STATI[st] || st}</span>`;
    const voce = (x, gestisci) => `<div class="idea"><div class="idea-h"><span>${IDEA_ICO[x.tipo] || "💡"} ${gestisci ? `<b>${esc(x.display_name || "?")}</b> · ` : ""}${dlab(String(x.creata_il).slice(0, 10))}</span>${badge(x.stato)}</div><p>${esc(x.testo)}</p>
      ${x.risposta && !gestisci ? `<p class="idea-r">💬 ${esc(x.risposta)}</p>` : ""}
      ${gestisci ? `<div class="idea-g"><select data-ist="${x.id}">${Object.entries(IDEA_STATI).map(([k, l]) => `<option value="${k}" ${k === x.stato ? "selected" : ""}>${l}</option>`).join("")}</select>
        <input data-iri="${x.id}" placeholder="Risposta (facoltativa)" value="${esc(x.risposta || "")}" maxlength="500"><button class="btn sm" data-isa="${x.id}">Salva</button></div>` : ""}</div>`;
    h = top("Cassetto delle idee", "", "Gilda") + `<div class="card"><div class="idea-top"><span class="bulb">💡</span><p class="hint" style="margin:0">Hai un'idea per migliorare l'app? Una cosa che manca, che non funziona o che faresti diversamente? Scrivila qui: la legge lo sviluppatore.</p></div>
      <div class="seg" id="id-tipi" style="margin:12px 0 10px">${Object.entries(IDEA_TIPI).map(([k, l]) => `<button type="button" data-it="${k}" class="${k === (S.ideaTipo || "idea") ? "on" : ""}">${l}</button>`).join("")}</div>
      <label class="f"><span>La tua idea</span><textarea id="id-txt" rows="4" maxlength="2000" placeholder="Scrivi qui…">${esc(S.ideaBozza || "")}</textarea></label>
      <p class="err" id="id-err"></p><button class="btn pri" style="width:100%" id="id-send">Invia l'idea</button></div>
      ${dev ? `<div class="card"><h3>Idee ricevute${altre.filter(x => x.stato === "nuova").length ? ` <span class="badge st-nuova">${altre.filter(x => x.stato === "nuova").length} ${altre.filter(x => x.stato === "nuova").length === 1 ? "nuova" : "nuove"}</span>` : ""}</h3>${altre.map(x => voce(x, true)).join("") || `<p class="empty">Nessuna idea dagli altri, per ora.</p>`}</div>` : ""}
      <div class="card"><h3>Le tue idee</h3>${S.idee == null ? `<p class="empty">Caricamento…</p>` : mie.map(x => voce(x, false)).join("") || `<p class="empty">Non hai ancora mandato idee.</p>`}</div>`;
    if (S.idee == null) rpc("pp_idee").then(r => { S.idee = r || []; if (S.sub === "idee") draw(); }).catch(() => { S.idee = []; if (S.sub === "idee") draw(); });
  } else if (S.tab === "gruppo" && S.sub === "regole") {   // sottopagina: il regolamento completo del punteggio
    h = top("Regolamento", "Come si contano punti, classifiche ed esperienza", "Gilda") + regolamento();
  } else if (S.tab === "gruppo" && S.sub === "giocatori") {   // sottopagina: tutti i giocatori
    const mem = D.members.filter(m => m.status === "approved").sort((a, b) => (b.user_id === uid()) - (a.user_id === uid()) || a.display_name.localeCompare(b.display_name));
    h = top(`Giocatori`, `${mem.length} nel gruppo`, "Gilda") + `<div class="card">${mem.map(m => { const mv = mossaDi(m.user_id); return `<div class="row tap" data-gp="${m.user_id}">${av(P[m.user_id] || { name: m.display_name, color: "#888" })}<span class="n"><b>${esc(m.display_name)}${m.user_id === uid() ? " (tu)" : ""}</b><em>${mv ? `✦ ${esc(mv.n)}` : ""}${m.role === "admin" ? `${mv ? " · " : ""}amministratore` : ""}</em></span><b class="chev">›</b></div>`; }).join("")}</div>
      <p class="hint" style="text-align:center">Tocca un giocatore per le sue statistiche e la leggenda della sua mossa.</p>`;
  } else if (S.tab === "gruppo" && S.sub === "impo") {   // impostazioni: profilo, beffe, aspetto (+ Face ID e link dell'app)
    const me = D.members.find(m => m.user_id === uid());
    h = top("Impostazioni", "", "Gilda") + `<div class="card"><h3>👤 Profilo</h3><div class="row" style="border:0;padding-top:0">${av(P[uid()] || { name: me ? me.display_name : "", color: "#888" }, 56)}<span class="n"><b>${esc(me ? me.display_name : "")}</b><em>${me && me.avatar && window.AVATARS && AVATARS[me.avatar] ? `La tua mossa: <b style="display:inline;color:var(--accInk)">${esc(AVATARS[me.avatar].n)}</b>` : "Nessuna mossa scelta"}</em></span>
          <button class="btn sm" id="g-prof">${S.profilo ? "Fatto" : "Modifica"}</button></div>
        ${S.profilo ? `<p class="hint" style="margin:2px 0 8px">Scegli la tua mossa: è l'immagine che vedono gli altri. Ognuno ha la sua: quelle già prese non si possono scegliere.</p>${gridAvatar()}
        <label class="f" style="margin-top:12px"><span>Il tuo nome</span><input id="g-me" value="${esc(me ? me.display_name : "")}" maxlength="40"></label><button class="btn" id="g-me-s">Salva il nome</button>` : ""}</div>
      <div class="card"><h3>😜 Beffe su di me</h3><div class="seg" id="g-sfo"><button data-sfo="1" class="${(me || {}).no_sfotto ? "" : "on"}">Sì, sto al gioco</button><button data-sfo="0" class="${(me || {}).no_sfotto ? "on" : ""}">No, grazie</button></div>
        <p class="hint" style="margin:8px 0 0">Con «No» le tue sconfitte hanno una cronaca gentile, niente reazioni, premi scherzosi o cappotti su di te.</p></div>
      <div class="card"><h3>🎨 Aspetto</h3><div class="temi">${TEMI.map(([k, n, m, s1, s2]) => `<button type="button" data-tm="${k}" class="${leggiAspetto().t === k ? "on" : ""}"><i style="--m:${m};--s1:${s1};--s2:${s2}"></i>${n}</button>`).join("")}</div>
        <div class="seg" id="g-luce">${[["auto", "Automatico"], ["scuro", "Scuro"], ["chiaro", "Chiaro"]].map(([k, n]) => `<button type="button" data-lu="${k}" class="${leggiAspetto().m === k ? "on" : ""}">${n}</button>`).join("")}</div>
        <p class="hint" style="margin:8px 0 0">Automatico segue l'aspetto chiaro o scuro scelto sull'iPhone. Vale solo su questo telefono.</p></div>
      <div class="card"><h3>🖼️ Sfondo</h3><div class="sfondi">${SFONDI.map(([k, n, imp]) => { const ap = sfondoAperto(k), usa = document.documentElement.getAttribute("data-sfondo") || "magia";
          return `<button type="button" data-sfondo-k="${k}"${k === "magia" ? "" : ` data-sfondo="${k}"`} class="${usa === k ? "on" : ""}${ap ? "" : " chiuso"}"><i></i>${n}${ap ? "" : `<small>🔒 ${esc(IMPRESE.find(x => x[0] === imp)[2])}</small>`}</button>`; }).join("")}</div>
        <p class="hint" style="margin:8px 0 0">${S.dev && S.dev.sviluppatore ? "Tu li hai tutti sbloccati. Gli altri li conquistano con le imprese." : "Ogni sfondo si sblocca con un'impresa: tocca quelli chiusi per sapere quale."}</p></div>
      ${FID.ok ? `<div class="card" id="g-fid"><h3>🔐 ${FID.nome()}</h3>${FID.attivo()
        ? `<p class="hint">Attivo su questo iPhone.${FID.forte() ? " La sessione è cifrata e si apre solo con il tuo volto." : " Face ID fa da serratura dell'app."} Se lasci l'app in sottofondo per più di un minuto, al ritorno chiede di nuovo ${FID.nome()}.</p><button class="btn" id="g-fid-off">Togli ${FID.nome()} da questo iPhone</button>`
        : `<p class="hint">Entra guardando l'iPhone, senza scrivere la password. Vale solo per questo telefono.</p><button class="btn pri" id="g-fid-on">Attiva ${FID.nome()}</button>`}<p class="err" id="g-fid-err"></p></div>` : ""}
      <div class="card"><h3>🔗 Link dell'app</h3><p class="hint" style="margin-top:0">Copialo o condividilo con chi vuoi invitare. Aperto in Safari, si può aggiungere alla schermata Home.</p>
        <div class="btns" style="margin-top:4px"><button class="btn pri" id="g-copia">Copia link app</button>${navigator.share ? `<button class="btn" id="g-condividi">Condividi</button>` : ""}</div></div>`;
  } else if (S.tab === "gruppo" && String(S.sub || "").startsWith("acc:") && D.isAdmin) {   // gestione di un account
    const id = S.sub.slice(4), m = D.members.find(x => x.user_id === id), a = (S.account || []).find(x => x.user_id === id) || {}, mv = mossaDi(id), io = id === uid();
    const giocate = D.tutte.filter(x => gioc(x).includes(id) && x.status === "confirmed"), ult = giocate[giocate.length - 1];
    const quando = t => t ? new Date(t).toLocaleString("it-IT", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
    if (!m) { S.sub = "admin"; return disegna(); }
    h = top(m.display_name, "Gestione account", "Amministratore") + `<div class="card"><div class="row" style="border:0;padding-top:0">${av(P[id] || { name: m.display_name, color: "#888" }, 56)}<span class="n"><b>${esc(m.display_name)}${io ? " (tu)" : ""}</b><em>${m.role === "admin" ? "👑 amministratore" : "giocatore"}${mv ? ` · ✦ ${esc(mv.n)}` : ""}</em></span></div>
        <div class="kv"><span>Nome utente per entrare</span><b>${a.username ? esc(a.username) : S.account ? "—" : "…"}</b></div>
        <div class="kv"><span>Nel gruppo dal</span><b>${m.approved_at || a.creato ? dlab(String(m.approved_at || a.creato).slice(0, 10)) : "—"}</b></div>
        <div class="kv"><span>Ultimo accesso</span><b>${S.account ? quando(a.ultimo_accesso) : "…"}</b></div>
        <div class="kv"><span>Partite valide</span><b>${giocate.length}${ult ? ` · l'ultima il ${dlab(ult.played_on)}` : ""}</b></div>
        <div class="kv"><span>Beffe</span><b>${m.no_sfotto ? "spente" : "attive"}</b></div></div>
      <div class="card"><h3>✏️ Nome</h3><label class="f"><input id="acc-nome" value="${esc(m.display_name)}" maxlength="40"></label><button class="btn" id="acc-ren">Salva il nome</button></div>
      ${io ? `<p class="hint" style="text-align:center">Per il tuo account usa <b>Impostazioni</b>. Gli altri amministratori possono gestirti da qui.</p>` : `<div class="card acc-azioni"><h3>🛡️ Azioni</h3>
        <button class="btn" data-pw="${id}">🔑 Codice per una nuova password</button>
        <button class="btn" data-adm="${id}|${m.role === "admin" ? "player" : "admin"}">${m.role === "admin" ? "Togli da amministratore" : "👑 Rendi amministratore"}</button>
        ${m.avatar ? `<button class="btn" id="acc-mossa">Togli la mossa (dovrà sceglierne un'altra)</button>` : ""}
        <button class="btn danger" data-rem="${id}">Togli dal gruppo</button>
        <p class="hint" style="margin:10px 0 0">Togliendolo dal gruppo le sue partite restano in classifica, ma con il suo account non si entra più.</p></div>`}`;
    if (S.account == null) rpc("pp_admin_account", { g: g.id }).then(r => { S.account = r || []; if (String(S.sub || "").startsWith("acc:")) draw(); }).catch(() => { S.account = []; });
  } else if (S.tab === "gruppo" && S.sub === "admin" && D.isAdmin) {   // amministratore: account, nome del gruppo, inviti
    const mem = D.members.filter(m => m.status === "approved").sort((a, b) => (b.user_id === uid()) - (a.user_id === uid()) || a.display_name.localeCompare(b.display_name));
    h = top("Amministratore", g.name, "Gilda");
    if (S.newCred) h += `<div class="card"><h3>${S.newCred.tipo === "password" ? "Codice per la nuova password" : "Invito pronto"}</h3>
        <h4 class="dsub" style="margin-top:0">📷 È qui con te: QR code</h4>
        <div class="qr">${qrSvg(credLink(S.newCred))}</div>
        <p class="hint" style="text-align:center;margin:8px 0 14px">${esc(S.newCred.nome)} lo inquadra con la fotocamera del suo telefono: nome utente e codice sono già dentro, deve solo scegliere la password.</p>
        <h4 class="dsub">✉️ È lontano: messaggio</h4>
        <p class="hint">Mandalo con «Condividi» (WhatsApp, Messaggi…). QR e messaggio contengono lo stesso codice: vale 7 giorni, per una volta sola, e chiudendo questa scheda non si potrà rileggere.</p>
        <div class="code" style="white-space:pre-wrap">${esc(credMsg(S.newCred, g))}</div>
        <div class="btns"><button class="btn pri" id="g-share">Condividi</button><button class="btn" id="g-copy">Copia</button><button class="btn" id="g-done">Fatto</button></div>
        ${S.newCred.tipo === "password" ? "" : `<button class="btn danger wide" id="g-annulla-inv" style="margin:10px 0 0;width:100%">Annulla questo invito</button>`}</div>`;
    h += `<div class="card"><h3>👥 Gestione account</h3>${mem.map(m => `<div class="row tap" data-acc="${m.user_id}">${av(P[m.user_id] || { name: m.display_name, color: "#888" }, 36)}<span class="n"><b>${esc(m.display_name)}${m.user_id === uid() ? " (tu)" : ""}</b><em>${m.role === "admin" ? "👑 amministratore" : "giocatore"}${m.avatar ? "" : " · senza mossa"}</em></span><b class="chev">›</b></div>`).join("")}
        <p class="hint" style="margin:8px 0 0">Tocca un giocatore per cambiargli il nome, dargli un codice per una nuova password, renderlo amministratore o toglierlo.</p></div>
      ${S.newCred ? "" : `<div class="card"><h3>✉️ Invita un giocatore</h3><p class="hint">Nessuno può registrarsi da solo: gli mostri un QR code, o gli mandi un link, e lui sceglie la sua password.</p>
        <div class="two"><input id="a-n" maxlength="30" placeholder="Nome" autocapitalize="words"><input id="a-c" maxlength="30" placeholder="Cognome" autocapitalize="words"></div>
        <button class="btn pri" style="width:100%;margin-top:6px" id="a-go">Crea l'invito</button><p class="err" id="a-err"></p></div>`}
      <div class="card"><h3>⏳ Inviti in attesa</h3>${D.invites.length ? D.invites.map(i => `<div class="match"><div class="l1"><b>${esc(i.display_name)}</b></div>
        <div class="l2"><span>${esc(i.username)} · ${new Date(i.scade) < new Date() ? "scaduto" : "vale fino al " + dlab(i.scade.slice(0, 10))}</span></div>
        <div class="btns"><button class="btn sm" data-reinv="${esc(i.username)}">Nuovo codice</button><button class="btn danger sm" data-delinv="${esc(i.username)}">Annulla</button></div></div>`).join("") : `<p class="empty">Nessun invito in attesa.</p>`}</div>
      <div class="card"><h3>🏰 Nome del gruppo</h3><label class="f"><input id="g-n" value="${esc(g.name)}" maxlength="60"></label><button class="btn" id="g-save">Salva</button></div>`;
  } else if (S.tab === "gruppo" && S.sub === "dev" && S.dev && S.dev.sviluppatore) {   // sviluppatore: versioni e rilascio con le novità
    const base = window.PP_BASE || "./", inDev = base === "./", ril = S.dev.rilasciata || 0;
    const nuove = NOVITA.map((x, i) => ({ i, v: x[0], t: x[1] })).filter(x => x.v > ril);
    if (!S.scelte || S.scelte.v !== VERSIONE) S.scelte = { v: VERSIONE, on: {}, testi: {}, extra: [] };   // di partenza nessuna spunta: scegli tu cosa annunciare
    const sc = S.scelte, storico = S.dev.storico || [], n = novitaScelte().length;
    h = top("Sviluppatore", "Visibile solo a te", "Gilda") + `<div class="card dev"><h3>🛠️ Versione dell'app</h3>
        <div class="kv"><span>Stai usando</span><b>${inDev ? `versione in sviluppo ${VERSIONE}` : `versione degli altri ${VERSIONE}`}</b></div>
        <div class="kv"><span>Gli altri usano</span><b>${ril ? "versione " + ril : "nessuna rilasciata"}</b></div>
        ${window.DEMO_HANDLER ? "" : `<button class="btn" style="width:100%;margin-top:10px" id="dev-vista">${inDev ? "Prova la versione degli altri" : "Torna alla versione in sviluppo"}</button>`}</div>`;
    if (inDev && VERSIONE > ril) h += `<div class="card"><h3>🚀 Rilascia la versione ${VERSIONE}</h3>
        <p class="hint" style="margin-top:0">Scegli le novità da comunicare: gli altri le vedono una volta sola, alla prima apertura della nuova versione. Tocca un testo per cambiarne le parole.</p>
        <div class="nv-sel">${nuove.map(x => `<label class="nv-r"><input type="checkbox" data-nvon="${x.i}" ${sc.on[x.i] ? "checked" : ""}><textarea class="nv-txt" rows="1" data-nvtx="${x.i}" maxlength="140">${esc(sc.testi[x.i] != null ? sc.testi[x.i] : x.t)}</textarea></label>`).join("")}
        ${sc.extra.map((t, k) => `<label class="nv-r"><input type="checkbox" checked data-nvxdel="${k}"><textarea class="nv-txt" rows="1" data-nvx="${k}" maxlength="140">${esc(t)}</textarea></label>`).join("")}</div>
        <div class="nv-add"><input id="nv-nuova" maxlength="140" placeholder="Aggiungi una novità…"><button class="btn sm" id="nv-agg" style="flex:0 0 auto">Aggiungi</button></div>
        <p class="hint" id="nv-conta" style="margin:8px 0">${n} novità da comunicare${n ? "" : ": nessuna finestra di novità per gli altri"}.</p>
        <div class="btns"><button class="btn" id="nv-ante">Anteprima</button><button class="btn pri" id="dev-ril">Rilascia a tutti</button></div><p class="err" id="dev-err"></p></div>`;
    else if (inDev) h += `<div class="card"><p class="hint" style="margin:0">Gli altri hanno già l'ultima versione. Quando arriverà la prossima, qui potrai scegliere le novità da comunicare e rilasciarla.</p></div>`;
    h += `<div class="card"><h3>📜 Rilasci passati</h3>${storico.length ? storico.map(r => `<div class="nv-old"><div class="kv"><span><b>Versione ${r.versione}</b></span><b>${r.il ? dlab(String(r.il).slice(0, 10)) : ""}</b></div>
        ${(r.novita || []).length ? `<ul>${r.novita.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="hint" style="margin:2px 0 0">Nessuna novità comunicata.</p>`}</div>`).join("") : `<p class="empty">Ancora nessun rilascio con le novità.</p>`}</div>`;
  } else if (S.tab === "gruppo") {
    const nG = D.members.filter(m => m.status === "approved").length, dev = S.dev && S.dev.sviluppatore, ril = (S.dev || {}).rilasciata || 0;
    if (S.sub) S.sub = null;
    const voce = (k, ico, tit, sotto, extra) => `<div class="row tap" data-gsub="${k}"><span class="pos">${ico}</span><span class="n"><b>${tit}</b><em>${sotto}</em></span>${extra || ""}<b class="chev">›</b></div>`;
    h = top("Gilda", g.name) + `<div class="card menu gilda">
        ${voce("giocatori", "👥", "Giocatori", `${nG} nel gruppo`)}
        ${voce("impo", "⚙️", "Impostazioni", "Profilo, beffe, aspetto")}
        ${D.isAdmin ? voce("admin", "👑", "Amministratore", "Account, inviti, nome del gruppo", D.invites.length || S.newCred ? `<span class="badge">${S.newCred ? "codice pronto" : D.invites.length + (D.invites.length === 1 ? " invito" : " inviti")}</span>` : "") : ""}
        ${dev ? voce("dev", "🛠️", "Sviluppatore", `Versione ${VERSIONE} · gli altri: ${ril || "—"}`, VERSIONE > ril && (window.PP_BASE || "./") === "./" ? `<span class="badge st-nuova">da rilasciare</span>` : "") : ""}
        ${voce("idee", "💡", "Cassetto delle idee", dev ? "Le idee e i problemi segnalati dal gruppo" : "Proponi un'idea o segnala un problema")}
        ${voce("regole", "📜", "Regolamento", "Set, classifica, esperienza, bonus e imprese")}
        <div class="row tap" id="g-guida"><span class="pos">📖</span><span class="n"><b>Guida all'app</b><em>Partite, punti, classifiche e mosse</em></span><b class="chev">›</b></div></div>
      ${S.groups.length > 1 ? `<div class="card"><h3>I tuoi gruppi</h3>${S.groups.map(x => `<div class="row tap" data-grp="${x.group_id}"><span class="n"><b>${esc(x.name)}</b><em>${x.role === "admin" ? "amministratore" : "giocatore"}</em></span>${x.group_id === g.id ? `<span class="badge">aperto</span>` : ""}</div>`).join("")}</div>` : ""}
      <button class="btn danger wide" id="g-out">Esci da questo telefono</button>`;
  }
  $("#app").innerHTML = h;
  bind();
}
/* partite «solo chi ha vinto» inserite insieme (stessa persona, stessi giocatori, stesso giorno, a pochi minuti l'una dall'altra) = un blocco */
function raggruppa(ms) {
  const chiave = m => [m.created_by, m.doppio ? "d" : "s", m.doppio ? [[m.p1, m.a2].sort().join("+"), [m.p2, m.b2].sort().join("+")].sort().join("|") : [m.p1, m.p2].sort().join("|"), m.played_on].join("#");
  const out = [], aperti = {};
  ms.forEach(m => {
    if (m.sets.length || m.tournament_id) return out.push(m);
    const k = chiave(m), g = aperti[k], t = new Date(m.created_at).getTime();
    if (g && Math.abs(t - g.t) < 15 * 60000) { g.ms.push(m); g.t = t; } else { const n = { lotto: true, ms: [m], t }; aperti[k] = n; out.push(n); }
  });
  return out.map(x => x.lotto && x.ms.length === 1 ? x.ms[0] : x);
}
// un blocco: in cima il risultato complessivo, sotto le vittorie di ognuno (da confermare o contestare separatamente)
function lottoBox(L, conBottoni) {
  const D = S.data, m0 = L.ms[0], per = {};
  L.ms.forEach(m => { const k = vincitori(m).join("+"); (per[k] = per[k] || { chi: vincitori(m), ms: [] }).ms.push(m); });
  const lati = [[m0.p1, m0.doppio ? m0.a2 : null], [m0.p2, m0.doppio ? m0.b2 : null]].map(x => x.filter(Boolean));
  const n = lato => (Object.values(per).find(b => b.chi.includes(lato[0])) || { ms: [] }).ms.length, n1 = n(lati[0]), n2 = n(lati[1]);
  const nomi = ids => ids.map(id => esc(D.name(id))).join(" e ");
  return `<div class="lotto"><div class="lt-h">📦 ${L.ms.length} partite senza punteggio · ${dlab(m0.played_on)}${m0.doppio ? " · doppio" : ""}</div>
    <div class="lt-s"><span class="${n1 > n2 ? "w" : "p"}">${n1 > n2 ? "🏆 " : ""}${nomi(lati[0])}</span> <span class="ris">${n1}–${n2}</span> <span class="${n2 > n1 ? "w" : "p"}">${n2 > n1 ? "🏆 " : ""}${nomi(lati[1])}</span></div>
    ${Object.values(per).map(b => `<div class="lt-b"><span>🏆 <b>${nomi(b.chi)}</b> ${b.chi.length > 1 ? "hanno" : "ha"} vinto <b>${b.ms.length}</b> ${b.ms.length === 1 ? "partita" : "partite"}</span>
      ${conBottoni ? `<div class="btns"><button class="btn ok sm" data-lok="${b.ms.map(m => m.id).join(",")}">Confermo</button><button class="btn no sm" data-lko="${b.ms.map(m => m.id).join(",")}">Non è andata così</button></div>` : ""}</div>`).join("")}
    ${conBottoni ? "" : `<div class="l2" style="margin-top:4px"><span>Inserite da ${esc(D.name(m0.created_by))}</span><span>da confermare</span></div>`}</div>`;
}
function matchRow(m, extra, tap) {
  const D = S.data, a = lato(m, 1), b = lato(m, 2), sa = m.sets.filter(([x, y]) => x > y).length, sb = m.sets.length - sa;
  const t = m.tournament_id && D.tournaments.find(x => x.id === m.tournament_id);
  const vinc = m.status === "confirmed" ? (m.winner === m.p1 ? (m.doppio ? [m.p1, m.a2] : [m.p1]) : (m.doppio ? [m.p2, m.b2] : [m.p2])).map(mossaDi).filter(Boolean) : [];
  const riv = m.status === "confirmed" && vittoriaRivale(m).length;
  const cr = S.data && m.status === "confirmed" ? cronaca(m) : "";
  const tg = S.data && S.data.serie && S.data.serie.inc[m.id];
  const l3 = vinc.length ? `<div class="l3">${m.doppio ? "Vincono" : "Vince"} con ${vinc.map(x => `✦ ${esc(x.n)}`).join(" + ")}${riv ? ` · <b>⚔️ rivalità</b>` : ""}${tg ? ` · <b>💰 taglia +${tg}</b>` : ""}</div>` : "";
  return `<div class="match${tap ? " tap" : ""}"${tap ? ` data-mid="${m.id}"` : ""}><div class="l1"><span><span class="${m.winner === m.p1 ? "w" : "p"}">${m.winner === m.p1 ? "🏆 " : ""}${esc(a)}</span> <span class="ris">${m.sets.length ? `${sa}–${sb}` : "vs"}</span> <span class="${m.winner === m.p2 ? "w" : "p"}">${m.winner === m.p2 ? "🏆 " : ""}${esc(b)}</span></span><span style="color:var(--muted);font-size:13px">${m.sets.length ? m.sets.map(([x, y]) => `${x}-${y}`).join(" · ") : "senza punteggio"}</span></div>
    <div class="l2"><span>${dlab(m.played_on)}${m.doppio ? " · doppio" : ""}${t ? " · " + esc(t.name) : ""}</span><span>${m.status === "annullata" ? "annullata" : m.status === "pending" ? (m.serve_admin && !m.admin_ok && gioc(m).every(x => (m.conferme || []).includes(x)) ? "attende l'amministratore" : m.diretta ? "attende l'amministratore" : m.contestata_da ? "⚖️ contestata" : "da confermare") : m.proposta ? "correzione in attesa" : ""}${tap ? ' <b class="chev">›</b>' : ""}</span></div>${l3}${cr ? `<div class="cron">${esc(cr)}</div>` : ""}${reazioniHtml(m, false)}${extra || ""}</div>`;
}
// riquadro della correzione proposta (con i pulsanti se tocca a me rispondere)
// chi deve ancora confermare (partita o correzione)
// partite che contano subito: chi l'ha inserita la corregge o la toglie entro 24 ore, gli altri giocatori possono contestarla
const miaFresca = m => !!m.diretta && m.created_by === uid() && gioc(m).includes(uid()) && Date.now() - new Date(m.created_at) < 864e5;
const contestabile = m => !!m.diretta && ["confirmed", "pending"].includes(m.status) && m.created_by !== uid() && gioc(m).includes(uid());
const vecchia = g => !!g && (new Date(todayIso()) - new Date(g)) / 864e5 > 7;   // la approva l'amministratore
const btnContesta = m => contestabile(m) && Date.now() - new Date(m.created_at) < 7 * 864e5 ? `<div class="btns"><button class="btn no sm" data-ko="${m.id}">Contesta</button></div>` : "";
const btnMai = m => `<div class="btns"><button class="btn no sm" data-del="${m.id}">È vero, eliminala</button><button class="btn sm" data-ko="${m.id}">Si è giocata: scrivi il punteggio</button></div>`;
function mancano(ok, m, soloNomi) {
  const D = S.data, man = gioc(m).filter(p => !(ok || []).includes(p)).map(p => p === uid() ? "te" : D.name(p));
  const n = man.length > 1 ? `${man.slice(0, -1).map(esc).join(", ")} e ${esc(man[man.length - 1])}` : esc(man[0] || "");
  return soloNomi ? n : `${man.length > 1 ? "mancano" : "manca"} ${n}`;
}
function propostaBox(m, rispondo) {
  const D = S.data, P = m.proposta, st = P.sets || [], sa = st.filter(([x, y]) => x > y).length;
  const ris = st.length ? `${sa}–${st.length - sa} (${st.map(([x, y]) => `${x}-${y}`).join(" · ")})` : `vince ${esc(P.winner === m.p1 ? lato(m, 1) : lato(m, 2))}`;
  return `<div class="prop"><b>Correzione proposta da ${esc(D.name(m.proposta_da))}</b><span>${ris}${P.played_on !== m.played_on ? " · " + dlab(P.played_on) : ""}</span>
    ${rispondo ? `<div class="btns"><button class="btn ok sm" data-cok="${m.id}">Confermo la correzione</button><button class="btn no sm" data-cko="${m.id}">Rifiuto</button></div>`
      : `<em>Manca la conferma di ${mancano(m.proposta_ok, m, true)}. Fino ad allora vale il risultato di prima.</em>`}</div>`;
}
const matchList = ms => ms.length ? ms.map(m => matchRow(m)).join("") : `<p class="empty">Ancora nessuna partita.</p>`;
/* punti per set: 21 (2 di scarto dal 20-20) oppure 11 (2 di scarto dal 10-10); le partite vecchie senza indicazione si riconoscono dai punteggi */
const ptMemo = () => { let n = 21; try { n = +localStorage.getItem("pp-pt") || 21; } catch (e) { } return [11, 21].includes(n) ? n : 21; };
const puntiDi = m => m.punti || (m.sets.some(([a, b]) => Math.max(a, b) >= 21) ? 21 : 11);
const setCompleto = (p, q, pt) => Math.max(p, q) >= pt && Math.abs(p - q) >= 2 && (Math.max(p, q) === pt || Math.abs(p - q) === 2);
const setMemo = () => { let n = 3; try { n = +localStorage.getItem("pp-set") || 3; } catch (e) { } return [1, 3].includes(n) ? n : 3; };
// partita di torneo in corso: i set già scritti restano su questo telefono finché non si preme «Fine partita»
const chiaveParz = (tid, key) => `pp-parz-${tid}-${key}`;
// il parziale si legge dal database (lo vedono tutti); se manca, quello rimasto su questo telefono
const leggiParz = (tid, key) => { const r = ((S.data || {}).parziali || []).find(x => x.tournament_id === tid && x.round_key === key); if (r) return r.sets;
  try { return JSON.parse(localStorage.getItem(chiaveParz(tid, key)) || "null"); } catch (e) { return null; } };
const parziale = (tid, key) => { const p = leggiParz(tid, key); if (!p) return null; const f = p.filter(([x, y]) => x !== "" && y !== "" && +x !== +y);
  return f.length ? [f.filter(([x, y]) => +x > +y).length, f.filter(([x, y]) => +x < +y).length] : null; };
const setRows = (n, sv) => Array.from({ length: n }, (_, i) => `<div class="sets"><span>Set ${i + 1}</span><input inputmode="numeric" pattern="[0-9]*" data-s="${i}a" value="${sv(i, 0)}"><input inputmode="numeric" pattern="[0-9]*" data-s="${i}b" value="${sv(i, 1)}"></div>`).join("");
function newMatchForm(pre) {
  const D = S.data, me = uid(), ppl = D.ranking, t = pre && pre.tour && D.tournaments.find(x => x.id === pre.tour), E = pre && pre.edit;
  // numero di set: nei tornei lo decide il torneo; altrimenti 3, oppure l'ultima scelta fatta su questo telefono
  const bo = t ? t.best_of : Math.max(setMemo(), E ? E.sets.length : 0), soloV = E && !E.sets.length, parz = t && pre.key ? leggiParz(t.id, pre.key) : null,
    sv = (i, j) => E && E.sets[i] ? E.sets[i][j] : parz && parz[i] ? parz[i][j] : "";
  const opt = sel => ppl.map(p => `<option value="${p.id}" ${p.id === sel ? "selected" : ""}>${esc(p.name)}${p.id === me ? " (tu)" : ""}</option>`).join("");
  const dop = E ? !!E.doppio : !pre && S.doppio && ppl.length >= 4, altri = ppl.filter(p => p.id !== me).map(p => p.id);
  const Sc = !pre && S.scelta || {};
  const a = pre ? pre.a : me, b = pre ? pre.b : Sc.b || altri[dop ? 1 : 0], a2 = pre ? pre.a2 : Sc.a2 || altri[0], b2 = pre ? pre.b2 : Sc.b2 || altri[2];
  if (ppl.length < 2) return `<div class="card"><p class="empty">Serve almeno un altro giocatore nel gruppo.</p></div>`;
  const chi = dop ? "tutti e quattro i giocatori" : "tutti e due i giocatori";
  return `${!pre && !S.scelta ? `<div class="seg" id="m-tipo" style="margin:0 14px 10px"><button data-tipo="s" class="${dop ? "" : "on"}">Singolo</button><button data-tipo="d" class="${dop ? "on" : ""}">Doppio</button></div>` : ""}
    <div class="card">${t ? `<p class="hint" style="margin-top:0">Torneo: <b>${esc(t.name)}</b></p>` : ""}${!pre && S.doppio && ppl.length < 4 ? `<p class="hint" style="margin-top:0">Per il doppio servono almeno 4 giocatori nel gruppo.</p>` : ""}
    ${t ? `<p class="hint" style="margin-top:0">Segna un set alla volta: puoi tornare al torneo quando vuoi, il parziale resta salvato e lo vedono tutti. Lo vedono tutti; lo segnano solo i giocatori del torneo, e il risultato finale vale subito, senza conferma. Set a <b>${t.punti || 11} punti</b>. Tocca <b>Fine partita</b> quando qualcuno ha vinto ${Math.ceil(t.best_of / 2)} ${Math.ceil(t.best_of / 2) === 1 ? "set" : "set"}.</p><div id="m-mode" hidden><button data-mm="set" class="on"></button></div>`
      : `<div class="seg" id="m-mode" style="margin-bottom:10px"><button data-mm="set" class="${soloV ? "" : "on"}">Con i punteggi</button><button data-mm="win" class="${soloV ? "on" : ""}">Solo chi ha vinto</button></div>`}
    ${dop ? `<div class="sets cop"><span></span><b>Coppia 1</b><b>Coppia 2</b></div>
      <div class="sets"><span></span><select id="m-a" ${pre ? "disabled" : ""}>${opt(a)}</select><select id="m-b" ${pre ? "disabled" : ""}>${opt(b)}</select></div>
      <div class="sets"><span></span><select id="m-a2" ${pre ? "disabled" : ""}>${opt(a2)}</select><select id="m-b2" ${pre ? "disabled" : ""}>${opt(b2)}</select></div>`
      : `<div class="sets"><span></span><select id="m-a" ${pre ? "disabled" : ""}>${opt(a)}</select><select id="m-b" ${pre ? "disabled" : ""}>${opt(b)}</select></div>`}
    ${t ? "" : `<label class="f" id="m-pt-row" ${soloV ? "hidden" : ""}><span>Set a</span><div class="seg" id="m-pt">${[21, 11].map(n => `<button type="button" data-pt="${n}" class="${n === (E && E.punti || ptMemo()) ? "on" : ""}">${n} punti</button>`).join("")}</div></label>`}
    ${t ? "" : `<label class="f" id="m-bo-row" ${soloV ? "hidden" : ""}><span>Al meglio dei</span><div class="seg" id="m-bo">${[1, 3].map(n => `<button type="button" data-bo="${n}" class="${n === bo ? "on" : ""}">${n} set</button>`).join("")}</div></label>`}
    <div id="m-sets" ${soloV ? "hidden" : ""}>${setRows(bo, sv)}</div>
    ${E || t ? "" : `<div id="m-tante" class="vinte" ${soloV ? "" : "hidden"}><p class="hint" style="margin:0 0 6px">Quante ne ha vinte ognuno? Si salvano tutte insieme.</p>
      ${["a", "b"].map(k => `<div class="vr"><span data-wl="${k}">${k === "a" ? "Sinistra" : "Destra"}</span><div class="step"><button type="button" data-st="${k}-">−</button><b id="m-n${k}">0</b><button type="button" data-st="${k}+">+</button></div></div>`).join("")}</div>`}
    <div id="m-win" class="sets" ${soloV && (E || t) ? "" : "hidden"}><span>Vince</span><button type="button" class="btn ${soloV && E.winner === E.p1 ? "pri" : ""}" data-w="a">Sinistra</button><button type="button" class="btn ${soloV && E.winner === E.p2 ? "pri" : ""}" data-w="b">Destra</button></div>
    <label class="f"><span>Giorno</span><input type="date" id="m-d" max="${todayIso()}" value="${E ? E.played_on : todayIso()}"></label>
    <p class="hint" id="m-hint" data-chi="${chi}">${E && contestabile(E) ? `Scrivi com'è andata davvero. La partita esce dalla classifica finché il punteggio non lo confermano ${chi}. I giocatori non si cambiano.` : E && miaFresca(E) ? "L'hai inserita tu da meno di 24 ore: la correzione vale subito. I giocatori non si cambiano." : E && E.status === "pending" ? `Scrivi il punteggio giusto e salva: poi lo devono confermare ${chi.replace("tutti e due i giocatori", "gli altri giocatori").replace("tutti e quattro i giocatori", "gli altri giocatori")}. I giocatori non si cambiano.` : E ? `Correggi i set, chi ha vinto o il giorno. La correzione vale quando l'hanno confermata ${chi}; fino ad allora resta il risultato di prima. I giocatori non si cambiano.` : `Lascia vuoti i set non giocati. Conta subito in classifica; chi ha giocato può contestarla.`}</p><p class="err" id="m-err"></p></div>
    <button class="btn pri wide" id="m-go" data-tour="${pre && pre.tour || ""}" data-key="${pre && pre.key || ""}" data-edit="${E ? E.id : ""}" data-bo="${t ? t.best_of : ""}" data-pt="${t ? t.punti || 11 : ""}">${E ? (contestabile(E) ? "Invia la contestazione" : "Salva correzione") : t ? "Fine partita" : "Salva partita"}</button>
    ${E && contestabile(E) ? `<button class="btn danger wide" data-mai="${E.id}">Questa partita non si è mai giocata</button>` : ""}
    ${E && E.status === "pending" && !E.diretta && !E.non_giocata && E.contestata_da !== uid() && gioc(E).includes(uid()) && !(E.conferme || []).includes(uid()) ? `<button class="btn danger wide" data-rifiuta="${E.id}">La partita non si è giocata: rifiutala</button>` : ""}`;
}

const credLink = c => pageUrl() + "?u=" + encodeURIComponent(c.utente) + (c.tipo === "password" ? "&r=" : "&c=") + encodeURIComponent(c.codice);   // lo stesso indirizzo per il messaggio e per il QR
function credMsg(c, g) {
  const link = credLink(c);
  return c.tipo === "password"
    ? `Ciao ${c.nome}! 🔑 Ecco il codice per scegliere una nuova password per «${g.name}»:\n${link}\n\nNome utente: ${c.utente}\nCodice: ${c.codice} (vale 7 giorni)`
    : `Ciao ${c.nome}! ⚔️ Sei stato arruolato in «${g.name}», la gilda del ping pong 🏓\nApri questo link e scegli la tua password:\n${link}\n\nNome utente: ${c.utente}\nCodice: ${c.codice} (vale 7 giorni)\n\nPuoi entrare anche direttamente dall'app (${pageUrl()}): scrivi il nome utente e, al posto della password, il codice.\nSu iPhone: Condividi › Aggiungi alla schermata Home, così la trovi come un'app.`;
}

/* ---------- azioni ---------- */
async function act(fn, ok) {
  try { await fn(); if (ok) toast(ok); await loadData(); draw(); }
  catch (e) { toast(e.message || "Non riuscito"); }
}
function bind() {
  const D = S.data, g = D.group;
  if ($("#back")) $("#back").onclick = () => { const x = String(S.sub || "");
    if (S.risultatoT) { S.risultatoT = false; draw(); scrollTo(0, 0); return; }   // dal segnapunti di una partita di torneo si torna al torneo
    if (S.tab === "gruppo" && x.startsWith("acc:")) { S.sub = "admin"; draw(); scrollTo(0, 0); return; }
    // tornare al Blasone se la scheda o la partita sono state aperte da lì
    if ((S.tab === "partite" && S.ritorno === "dash" && x && !x.startsWith("edit:")) || (S.tab === "classifica" && S.daDash && x && !x.startsWith("arch"))) {
      S.tab = "dash"; S.sub = null; S.ritorno = null; S.daDash = false; draw(); scrollTo(0, 0); return; } const dalDiario = S.tab === "partite" && S.ritorno === "diario" && x && !x.startsWith("edit:") && x !== "diario";
    S.sub = dalDiario ? "diario" : x.startsWith("edit:") ? x.slice(5) : x.startsWith("g:") ? "giocatori" : x.startsWith("arch:") ? "arch" : null; if (!dalDiario && x === "diario") S.ritorno = null; draw(); scrollTo(0, 0); };
  $$("[data-arch]").forEach(r => r.onclick = () => { S.sub = r.dataset.arch ? "arch:" + r.dataset.arch : "arch"; draw(); scrollTo(0, 0); });
  $$("[data-p]").forEach(r => r.onclick = () => { S.daDash = S.tab === "dash"; if (S.daDash) S.tab = "classifica"; S.sub = r.dataset.p; draw(); scrollTo(0, 0); });
  $$("#c-sez button").forEach(b => b.onclick = () => { const d = b.dataset.s === "diario"; S.tab = d ? "partite" : b.dataset.s; S.sub = d ? "diario" : null; S.ritorno = null; S.daDash = false; draw(); scrollTo(0, 0); });
  $$("[data-devpill]").forEach(b => b.onclick = () => { S.tab = "gruppo"; S.sub = "dev"; draw(); scrollTo(0, 0); });
  $$("[data-vai]").forEach(b => b.onclick = () => { S.tab = b.dataset.vai; S.sub = null; S.daDash = false; draw(); scrollTo(0, 0); });
  $$("#c-vista button").forEach(b => b.onclick = () => { S.vista = b.dataset.v; draw(); });
  if ($("#go-conf")) $("#go-conf").onclick = () => { S.tab = "partite"; draw(); };
  const ultimo = (ok, m) => gioc(m).every(p => p === uid() || (ok || []).includes(p));   // dopo di me l'hanno confermata tutti?
  const manca = m => m.doppio ? "mancano gli altri giocatori" : "manca l'altro giocatore";
  const trova = id => D.tutte.find(x => x.id === id);
  if ($("#conf-tutte")) $("#conf-tutte").onclick = async () => { const tutte = D.toConfirm.slice();
    if (!await domanda(`Confermare tutte e ${tutte.length} le partite da confermare? Controlla prima che i risultati siano giusti.`, "Confermo tutte")) return;
    $("#conf-tutte").disabled = true; let n = 0;
    try { for (const m of tutte) { await rpc(fn(m, "pp_confirm_match", "pp_confirm_doppio"), { mid: m.id, ok: true }); n++; } toast(`Confermate ${n} partite`); }
    catch (e) { toast((n ? `Confermate ${n} su ${tutte.length}. ` : "") + e.message); }
    await loadData(); draw(); };
  const tutteLe = async (ids, ok) => { let n = 0; try { for (const id of ids) { const m = trova(id); await rpc(fn(m, "pp_confirm_match", "pp_confirm_doppio"), { mid: id, ok }); n++; } }
    catch (e) { toast((n ? `Fatte ${n} su ${ids.length}. ` : "") + e.message); await loadData(); draw(); return; }
    toast(ok ? `Confermate ${n} partite` : `Rifiutate ${n} partite`); await loadData(); draw(); };
  $$("[data-lok]").forEach(b => b.onclick = () => { b.disabled = true; tutteLe(b.dataset.lok.split(","), true); });
  $$("[data-lko]").forEach(b => b.onclick = async () => { const ids = b.dataset.lko.split(",");
    if (await domanda(`Rifiutare queste ${ids.length === 1 ? "partita" : ids.length + " partite"}? Spariscono: chi le ha inserite può rimetterle giuste.`, "Rifiuta")) tutteLe(ids, false); });
  $$("[data-ok]").forEach(b => b.onclick = () => { const m = trova(b.dataset.ok);
    act(() => rpc(fn(m, "pp_confirm_match", "pp_confirm_doppio"), { mid: m.id, ok: true }), ultimo(m.conferme, m) ? "Confermata: entra in classifica" : "Conferma registrata: " + manca(m)); });
  // «Non è andata così»: si apre la correzione del punteggio (il nuovo risultato lo confermano gli altri); rifiutarla del tutto resta possibile da lì
  $$("[data-archimp]").forEach(b => b.onclick = e => { e.stopPropagation(); b.disabled = true; archiviaImprese(b.dataset.archimp.split(",")); });
  if ($("[data-tutteimp]")) $("[data-tutteimp]").onclick = () => { S.tutteImp = !S.tutteImp; draw(); };
  $$("[data-imp]").forEach(b => b.onclick = e => { e.stopPropagation(); const [k, id] = b.dataset.imp.split("|"); schedaImpresa(k, id); });
  $$("[data-mai]").forEach(b => b.onclick = async () => { const m = trova(b.dataset.mai); if (await domanda("Contestare la partita perché non si è mai giocata? Esce subito dalla classifica; poi decidono gli altri giocatori o l'amministratore.", "Contesta")) { S.sub = m.id; act(() => rpc(fn(m, "pp_contesta_match", "pp_contesta_doppio"), { mid: m.id, mai_giocata: true }), "Contestata: non conta in classifica"); } });
  $$("[data-ko]").forEach(b => b.onclick = e => { e.stopPropagation(); S.tab = "partite"; S.sub = "edit:" + b.dataset.ko; draw(); scrollTo(0, 0); });
  $$("[data-rifiuta]").forEach(b => b.onclick = async () => { const m = trova(b.dataset.rifiuta); if (await domanda("Rifiutare del tutto questa partita? Sparisce dalle partite da confermare.")) { S.sub = null; act(() => rpc(fn(m, "pp_confirm_match", "pp_confirm_doppio"), { mid: m.id, ok: false }), "Partita rifiutata"); } });
  $$("[data-del]").forEach(b => b.onclick = async () => { const m = trova(b.dataset.del); if (await domanda("Eliminare questa partita?")) { S.sub = null; act(() => rpc(fn(m, "pp_delete_match", "pp_delete_doppio"), { mid: m.id }), "Partita eliminata"); } });
  $$("[data-cok]").forEach(b => b.onclick = () => { const m = trova(b.dataset.cok);
    act(() => rpc(fn(m, "pp_rispondi_correzione", "pp_rispondi_correzione_doppio"), { mid: m.id, ok: true }), ultimo(m.proposta_ok, m) ? "Correzione applicata" : "Conferma registrata: " + manca(m)); });
  $$("[data-cko]").forEach(b => b.onclick = async () => { const m = trova(b.dataset.cko); if (await domanda("Rifiutare la correzione? Resta il risultato di prima.")) act(() => rpc(fn(m, "pp_rispondi_correzione", "pp_rispondi_correzione_doppio"), { mid: m.id, ok: false }), "Correzione rifiutata"); });
  $$("[data-mid]").forEach(r => r.onclick = () => { S.ritorno = S.tab === "partite" && S.sub === "diario" ? "diario" : S.tab === "dash" ? "dash" : null; S.tab = "partite"; S.sub = r.dataset.mid; draw(); scrollTo(0, 0); });
  if ($("#m-edit")) $("#m-edit").onclick = () => { S.sub = "edit:" + S.sub; draw(); scrollTo(0, 0); };
  if ($("#m-mode")) {
    const testoE = $("#m-hint").textContent;
    const tx = id => { const x = $(id); return x ? x.options[x.selectedIndex].text.replace(" (tu)", "") : ""; };
    const nm = () => { const la = tx("#m-a") + ($("#m-a2") ? " e " + tx("#m-a2") : ""), lb = tx("#m-b") + ($("#m-b2") ? " e " + tx("#m-b2") : "");
      $('[data-w="a"]').textContent = la; $('[data-w="b"]').textContent = lb; if ($('[data-wl="a"]')) { $('[data-wl="a"]').textContent = la; $('[data-wl="b"]').textContent = lb; } };
    const etGo = () => { const go = $("#m-go"); if (!go || go.dataset.edit) return; const w = $("#m-tante") && !$("#m-tante").hidden, tot = w ? +$("#m-na").textContent + +$("#m-nb").textContent : 1;
      go.textContent = w && tot > 1 ? `Salva ${tot} partite` : "Salva partita"; };
    $$("[data-st]").forEach(x => x.onclick = () => { const k = x.dataset.st[0], el = $("#m-n" + k), n = Math.max(0, Math.min(30, +el.textContent + (x.dataset.st[1] === "+" ? 1 : -1))); el.textContent = n; etGo(); });
    nm(); ["#m-a", "#m-b", "#m-a2", "#m-b2"].forEach(i => { if ($(i)) $(i).onchange = nm; });
    $$("#m-mode button").forEach(x => x.onclick = () => { $$("#m-mode button").forEach(y => y.classList.toggle("on", y === x)); const w = x.dataset.mm === "win";
      $("#m-sets").hidden = w; if ($("#m-tante")) $("#m-tante").hidden = !w; else $("#m-win").hidden = !w; if ($("#m-bo-row")) $("#m-bo-row").hidden = w; if ($("#m-pt-row")) $("#m-pt-row").hidden = w; etGo(); const E0 = !!$("#m-go").dataset.edit; $("#m-hint").textContent = w ? `${$("#m-tante") ? "Ogni partita vale come una da 1 set" : "Conta come vittoria in classifica (vale come una partita da 1 set)"}, ma non entra nelle percentuali di set e punti.${E0 ? "" : " Conta subito in classifica; chi ha giocato può contestarla."}` : E0 ? testoE : "Lascia vuoti i set non giocati. Conta subito in classifica; chi ha giocato può contestarla."; });
    if ($("#m-go") && $("#m-go").dataset.tour && $("#m-go").dataset.key) {
      const tid = $("#m-go").dataset.tour, rk = $("#m-go").dataset.key, pk = chiaveParz(tid, rk); let attesa = null;
      const salva = () => { const v = []; for (let i = 0; i < 7; i++) { const x = $(`[data-s="${i}a"]`), y = $(`[data-s="${i}b"]`); if (!x) break; v.push([x.value.replace(/\D/g, "").slice(0, 2), y.value.replace(/\D/g, "").slice(0, 2)]); }
        const pieno = v.some(([x, y]) => x !== "" || y !== "");
        try { if (pieno) localStorage.setItem(pk, JSON.stringify(v)); else localStorage.removeItem(pk); } catch (e) { }
        // nel database, così lo vedono tutti (poco dopo l'ultima cifra scritta)
        const P = S.data.parziali; S.data.parziali = P.filter(r => !(r.tournament_id === tid && r.round_key === rk)).concat(pieno ? [{ tournament_id: tid, round_key: rk, sets: v }] : []);
        clearTimeout(attesa); attesa = setTimeout(() => rpc("pp_parziale_salva", { tid, rkey: rk, s: v }).catch(() => { }), 600); };
      $$("[data-s]").forEach(i => i.addEventListener("input", salva));
    }
    $$("[data-w]").forEach(x => x.onclick = () => $$("[data-w]").forEach(y => y.classList.toggle("pri", y === x)));
    $$("#m-pt button").forEach(x => x.onclick = () => { $$("#m-pt button").forEach(y => y.classList.toggle("on", y === x)); try { localStorage.setItem("pp-pt", x.dataset.pt); } catch (e) { } });
    $$("#m-bo button").forEach(x => x.onclick = () => {   // cambia il numero di set (e lo ricorda su questo telefono), tenendo i punteggi già scritti
      const n = +x.dataset.bo, old = {}; $$("#m-sets input").forEach(i => old[i.dataset.s] = i.value);
      $$("#m-bo button").forEach(y => y.classList.toggle("on", y === x)); try { localStorage.setItem("pp-set", n); } catch (e) { }
      $("#m-sets").innerHTML = setRows(n, (i, j) => old[i + (j ? "b" : "a")] || "");
    });
  }
  $$("#m-tipo button").forEach(x => x.onclick = () => { S.doppio = x.dataset.tipo === "d"; S.pickD = null; draw(); });
  $$("[data-pick]").forEach(r => r.onclick = () => { S.scelta = { b: r.dataset.pick }; draw(); scrollTo(0, 0); });
  $$("[data-comp]").forEach(r => r.onclick = () => { S.pickD = { a2: r.dataset.comp, avv: [] }; draw(); scrollTo(0, 0); });
  $$("[data-avv]").forEach(r => r.onclick = () => { const v = S.pickD.avv, id = r.dataset.avv; S.pickD.avv = v.includes(id) ? v.filter(x => x !== id) : v.concat(id).slice(-2);
    if (S.pickD.avv.length === 2) { S.scelta = { a2: S.pickD.a2, b: S.pickD.avv[0], b2: S.pickD.avv[1] }; scrollTo(0, 0); } draw(); });
  if ($("#m-cambia-comp")) $("#m-cambia-comp").onclick = () => { S.pickD = null; draw(); };
  if ($("#m-ricomincia")) $("#m-ricomincia").onclick = () => { S.scelta = null; S.pickD = null; draw(); };
  if ($("#m-go")) $("#m-go").onclick = async () => {
    const a = $("#m-a").value, b = $("#m-b").value, sets = [], onlyWin = $("#m-mode .on").dataset.mm === "win";
    const dop = !!$("#m-a2"), a2 = dop ? $("#m-a2").value : null, b2 = dop ? $("#m-b2").value : null;
    if (($("#m-d").value || todayIso()) > todayIso()) return $("#m-err").textContent = "La data non può essere nel futuro";
    if (dop ? new Set([a, a2, b, b2]).size < 4 : a === b) return $("#m-err").textContent = dop ? "Scegli quattro giocatori diversi" : "Scegli due giocatori diversi";
    let win = null;
    if (onlyWin && $("#m-tante")) {   // più partite insieme: quante ne ha vinte ognuno
      const na = +$("#m-na").textContent, nb = +$("#m-nb").textContent, tot = na + nb;
      if (!tot) return $("#m-err").textContent = "Indica quante partite ha vinto ognuno";
      if (!await domanda(`Salvare ${tot === 1 ? "1 partita" : tot + " partite"}: ${na} vint${na === 1 ? "a" : "e"} da ${$('[data-wl="a"]').textContent}, ${nb} da ${$('[data-wl="b"]').textContent}?`, "Salva")) return;
      // le vittorie si alternano in modo uniforme, così i punti in classifica non dipendono dall'ordine
      const ord = []; let ia = 0, ib = 0; for (let i = 0; i < tot; i++) { if (ib >= nb || (ia < na && (ia + 1) / na <= (ib + 1) / nb)) { ord.push("a"); ia++; } else { ord.push("b"); ib++; } }
      $("#m-go").disabled = true; let fatte = 0;
      try { for (const k of ord) {
          if (dop) await rpc("pp_add_doppio", { g: g.id, a1: a, a2, b1: b, b2, s: [], day: $("#m-d").value || todayIso(), win: k, diretta: true });
          else await rpc("pp_add_match", { g: g.id, a, b, s: [], day: $("#m-d").value || todayIso(), tour: null, rkey: null, win: k === "a" ? a : b, diretta: true });
          fatte++; }
        toast(vecchia($("#m-d").value) ? `Salvate ${fatte} partite: aspettano l'amministratore` : `Salvate ${fatte} partite: contano in classifica`); await loadData(); S.tab = "partite"; S.sub = null; S.scelta = null; S.pickD = null; draw(); }
      catch (e) { $("#m-go").disabled = false; $("#m-err").textContent = (fatte ? `Salvate ${fatte} su ${tot}. ` : "") + e.message; if (fatte) { await loadData(); } }
      return;
    }
    if (onlyWin) { const w = $("#m-win .btn.pri"); if (!w) return $("#m-err").textContent = "Tocca chi ha vinto"; win = dop ? w.dataset.w : w.dataset.w === "a" ? a : b; }
    else for (let i = 0; i < 7; i++) { const x = $(`[data-s="${i}a"]`), y = $(`[data-s="${i}b"]`); if (!x) break;
      if (x.value === "" && y.value === "") continue; const sx = +x.value, sy = +y.value;
      if (x.value === "" || y.value === "" || sx === sy) return $("#m-err").textContent = `Controlla il set ${i + 1}`; sets.push([sx, sy]); }
    if (!onlyWin && !sets.length) return $("#m-err").textContent = "Inserisci almeno un set, oppure scegli «Solo chi ha vinto»";
    const wa = sets.filter(([x, y]) => x > y).length; if (!onlyWin && wa * 2 === sets.length) return $("#m-err").textContent = "La partita deve avere un vincitore";
    const ptScelto = $("#m-pt .on") ? +$("#m-pt .on").dataset.pt : null;   // partite libere: punti per set scelti qui
    if (!onlyWin && ptScelto && !$("#m-go").dataset.edit) for (let i = 0; i < sets.length; i++) if (!setCompleto(sets[i][0], sets[i][1], ptScelto))
      return $("#m-err").textContent = `Il set ${i + 1} non è completo: si vince a ${ptScelto} con almeno 2 punti di vantaggio (ai vantaggi, di 2 esatti).`;
    if ($("#m-go").dataset.bo) { const serve = Math.ceil(+$("#m-go").dataset.bo / 2), wb = sets.length - wa;
      // ogni set completo (a 11 con 2 punti di vantaggio) e nessun set dopo che la partita è già decisa
      let xa = 0, xb = 0;
      for (let i = 0; i < sets.length; i++) { const [p, q] = sets[i], M = Math.max(p, q), d = Math.abs(p - q);
        const tp = +$("#m-go").dataset.pt || 11;
        if (!setCompleto(p, q, tp)) return $("#m-err").textContent = `Il set ${i + 1} non è completo: si vince a ${tp} con almeno 2 punti di vantaggio (ai vantaggi, di 2 esatti).`;
        if (Math.max(xa, xb) >= serve) return $("#m-err").textContent = `Dopo il set ${i} la partita era già finita: togli i set in più.`;
        p > q ? xa++ : xb++; }
      if (wa < serve && wb < serve) return $("#m-err").textContent = `Partita non ancora finita: serve che qualcuno vinca ${serve} set (ora ${wa}–${wb}). Il parziale resta salvato.`; }
    $("#m-go").disabled = true;
    if ($("#m-go").dataset.edit) {
      const mid = $("#m-go").dataset.edit, E1 = D.tutte.find(x => x.id === mid), con = E1 && (contestabile(E1) || miaFresca(E1));
      try { const r = await rpc(`pp_${con ? "contesta" : "update"}_${dop ? "doppio" : "match"}`, { mid, s: sets, day: $("#m-d").value || todayIso(), win });
        toast(r === "contestata" ? "Contestata: ora il punteggio va confermato" : r === "corretta" ? "Partita corretta" : r === "proposta" ? "Correzione inviata: aspetta la conferma" : "Partita corretta: aspetta la conferma"); await loadData(); S.sub = mid; draw(); }
      catch (e) { $("#m-go").disabled = false; $("#m-err").textContent = e.message; }
      return;
    }
    if (dop) {
      try { await rpc("pp_add_doppio", Object.assign({ g: g.id, a1: a, a2, b1: b, b2, s: sets, day: $("#m-d").value || todayIso(), win, diretta: true }, ptScelto && sets.length ? { pt: ptScelto } : {}));
        toast(vecchia($("#m-d").value) ? "Salvata: è di più di 7 giorni fa, l'approva l'amministratore" : "Salvata: conta in classifica"); await loadData(); S.tab = "partite"; S.sub = null; S.scelta = null; S.pickD = null; draw(); }
      catch (e) { $("#m-go").disabled = false; $("#m-err").textContent = e.message; }
      return;
    }
    const torneo = !!$("#m-go").dataset.tour;   // nei tornei il risultato vale subito, senza conferma
    try { await rpc("pp_add_match", Object.assign({ g: g.id, a, b, s: sets, day: $("#m-d").value || todayIso(), tour: $("#m-go").dataset.tour || null, rkey: $("#m-go").dataset.key || null, win, diretta: true }, !torneo && ptScelto ? { pt: ptScelto } : {}));
      toast(torneo ? "Risultato registrato nel torneo" : vecchia($("#m-d").value) ? "Salvata: è di più di 7 giorni fa, l'approva l'amministratore" : "Salvata: conta in classifica");
      const tid = $("#m-go").dataset.tour; if (tid) { try { localStorage.removeItem(chiaveParz(tid, $("#m-go").dataset.key)); } catch (e) { }
        await rpc("pp_parziale_salva", { tid, rkey: $("#m-go").dataset.key, s: [] }).catch(() => { }); }
      await loadData(); if (tid) { S.tab = "tornei"; S.sub = tid; } else { S.tab = "partite"; S.sub = null; } S.scelta = null; S.pickD = null; draw(); }
    catch (e) { $("#m-go").disabled = false; $("#m-err").textContent = e.message; }
  };
  $$("[data-play]").forEach(r => r.onclick = () => { const [a, b, key] = r.dataset.play.split("|"); S.risultatoT = true; scrollTo(0, 0);
    $("#app").innerHTML = `<div class="top"><button class="back" id="back">‹ Torneo</button><h1>${stemma("tornei")}<span class="tt">Risultato</span></h1></div>` + newMatchForm({ a, b, tour: S.sub, key }); bind(); });
  $$("[data-t]").forEach(r => r.onclick = () => { S.sub = r.dataset.t; draw(); scrollTo(0, 0); });
  if ($("#t-new")) $("#t-new").onclick = () => { S.sub = "new"; draw(); };
  if ($("#t-k")) $$("#t-k button").forEach(b => b.onclick = () => $$("#t-k button").forEach(x => x.classList.toggle("on", x === b)));
  if ($("#t-pt")) $$("#t-pt button").forEach(b => b.onclick = () => { $$("#t-pt button").forEach(x => x.classList.toggle("on", x === b)); try { localStorage.setItem("pp-pt", b.dataset.pt); } catch (e) { } });
  if ($("#t-pr")) {
    const agg = () => { $("#t-pr-box").hidden = $("#t-pr .on").dataset.pr === "0"; $("#t-pr-an").innerHTML = premioHtml(+$("#t-q .on").dataset.q, $$(".chk input:checked").length, $("#t-k .on").dataset.k); };
    ["#t-pr", "#t-q"].forEach(k => $$(k + " button").forEach(b => b.onclick = () => { $$(k + " button").forEach(x => x.classList.toggle("on", x === b)); agg(); }));
    $$("#t-k button").forEach(b => b.addEventListener("click", agg)); $$(".chk input").forEach(x => x.addEventListener("change", agg)); agg();
  }
  if ($("#t-go")) $("#t-go").onclick = async () => {
    const name = $("#t-n").value.trim(), kind = $("#t-k .on").dataset.k, bo = +$("#t-bo .on").dataset.bo, pl = $$(".chk input:checked").map(x => x.value);
    if (!name) return $("#t-err").textContent = "Dai un nome al torneo"; if (pl.length < 2) return $("#t-err").textContent = "Servono almeno 2 giocatori";
    const quota = $("#t-pr .on").dataset.pr === "1" ? +$("#t-q .on").dataset.q : null;
    if (quota && pl.length < minPremio(kind)) return $("#t-err").textContent = `Con il premio in denaro servono almeno ${minPremio(kind)} giocatori`;
    if (quota && pl.includes(uid()) && !await domanda(`Creare «${name}» con quota di ${quota} €? Ti iscrivi subito anche tu.`, "Crea")) return;
    $("#t-go").disabled = true;
    try { const id = await rpc("pp_crea_torneo", Object.assign({ g: g.id, tname: name, tkind: kind, bo, invitati: pl, pt: +$("#t-pt .on").dataset.pt }, quota ? { quota } : {}));
      await loadData(); S.sub = id; draw(); toast("Torneo creato: inviti mandati"); } catch (e) { $("#t-go").disabled = false; $("#t-err").textContent = e.message; }
  };
  const t = S.tab === "tornei" && S.sub && D.tournaments.find(x => x.id === S.sub);
  const saveT = (st, win) => rpc("pp_save_tournament", { g: g.id, tid: t.id, tname: t.name, tkind: t.kind, bo: t.best_of, plist: t.players, br: t.bracket, st, win });
  if ($("#t-close")) $("#t-close").onclick = () => act(() => saveT("concluso", tourState(t).champion), "Torneo concluso");
  if ($("#t-open")) $("#t-open").onclick = () => act(() => saveT("in_corso", null), "Torneo riaperto");
  // l'ultima scelta di set e punti resta in memoria (la stessa della partita libera)
  $$("#t-bo button").forEach(x => x.onclick = () => { $$("#t-bo button").forEach(y => y.classList.toggle("on", y === x)); try { localStorage.setItem("pp-set", x.dataset.bo); } catch (e) { } });
  $$("[data-tsi]").forEach(b => b.onclick = async (e) => { e.stopPropagation(); const x = D.tournaments.find(y => y.id === b.dataset.tsi), q = x && x.quota;
    if (q && !await domanda(`Partecipare a «${x.name}»? La quota è di ${q} €: la dai a chi organizza, l'app non fa pagamenti.`, `Partecipo · ${q} €`)) return;
    act(() => rpc("pp_rispondi_torneo", Object.assign({ tid: b.dataset.tsi, ok: true }, q ? { quota_vista: q } : {})), "Sei iscritto"); });
  if ($("#t-nopr")) $("#t-nopr").onclick = async () => { if (await domanda("Togliere il premio in denaro? Il torneo resta, senza quota. Non si potrà rimettere.")) act(() => rpc("pp_torneo_togli_premio", { tid: S.sub }), "Premio tolto: il torneo è senza quota"); };
  $$("[data-tno]").forEach(b => b.onclick = (e) => { e.stopPropagation(); act(() => rpc("pp_rispondi_torneo", { tid: b.dataset.tno, ok: false }), "Risposta mandata"); });
  if ($("#t-avvia")) $("#t-avvia").onclick = async () => { const isc = t.iscritti || [];
    if (!await domanda(`Avviare «${t.name}» con ${isc.length} giocatori? Chi non ha confermato resta fuori.`)) return;
    act(() => rpc("pp_avvia_torneo", { tid: t.id, plist: isc, br: t.kind === "eliminazione" ? seedBracket(isc) : null }), "Torneo avviato"); };
  if ($("#t-del")) $("#t-del").onclick = async () => { if (await domanda(`Eliminare il torneo «${t.name}»? Le partite restano nella classifica.`)) act(async () => { await rpc("pp_delete_tournament", { tid: t.id }); S.sub = null; }, "Torneo eliminato"); };
  if ($("#a-go")) $("#a-go").onclick = async () => {
    const n = $("#a-n").value.trim(), c = $("#a-c").value.trim();
    if (!n || !c) return $("#a-err").textContent = "Scrivi nome e cognome";
    $("#a-go").disabled = true;
    try { S.newCred = { ...(await rpc("pp_invita", { g: g.id, nome: n, cognome: c })), tipo: "invito" }; await loadData(); draw(); scrollTo(0, 0); }
    catch (e) { $("#a-go").disabled = false; $("#a-err").textContent = e.message; }
  };
  const share = () => { const txt = credMsg(S.newCred, g); if (navigator.share) navigator.share({ text: txt }).catch(() => { }); else { navigator.clipboard.writeText(txt); toast("Messaggio copiato"); } };
  if ($("#g-share")) $("#g-share").onclick = share;
  if ($("#g-copy")) $("#g-copy").onclick = () => { navigator.clipboard.writeText(credMsg(S.newCred, g)); toast("Messaggio copiato"); };
  if ($("#g-done")) $("#g-done").onclick = () => { S.newCred = null; draw(); };
  if ($("#g-annulla-inv")) $("#g-annulla-inv").onclick = async () => { const c = S.newCred;
    if (!await domanda(`Annullare l'invito per ${c.nome}? Il codice smette di funzionare e il messaggio, se l'hai già mandato, non serve più.`, "Annulla l'invito")) return;
    S.newCred = null; act(() => rpc("pp_annulla_invito", { g: g.id, u: c.utente }), "Invito annullato"); };
  const codice = async args => { try { S.newCred = await rpc("pp_genera_codice", { g: g.id, ...args }); S.sub = "admin"; await loadData(); draw(); scrollTo(0, 0); } catch (e) { toast(e.message); } };
  $$("[data-reinv]").forEach(b => b.onclick = () => codice({ u: b.dataset.reinv, member: null }));
  $$("[data-delinv]").forEach(b => b.onclick = async () => { if (await domanda("Annullare l'invito? Il codice smette di funzionare.")) act(() => rpc("pp_annulla_invito", { g: g.id, u: b.dataset.delinv }), "Invito annullato"); });
  $$("[data-pw]").forEach(b => b.onclick = async () => { const m = D.members.find(x => x.user_id === b.dataset.pw);
    if (await domanda(`Creare per ${m.display_name} un codice per scegliere una nuova password? La password attuale funziona finché non la cambia.`)) codice({ u: null, member: m.user_id }); });
  $$("[data-rem]").forEach(b => b.onclick = async () => { if (await domanda("Togliere questo giocatore? Le sue partite restano in classifica, ma con il suo account non si entra più.")) { S.sub = S.sub && S.sub.startsWith("acc:") ? "admin" : "giocatori"; S.account = null; act(() => rpc("pp_admin_elimina", { g: g.id, member: b.dataset.rem }), "Giocatore tolto"); } });
  $$("[data-adm]").forEach(b => b.onclick = () => { const [m, r] = b.dataset.adm.split("|"); act(() => rpc("pp_set_member", { g: g.id, member: m, new_status: "approved", new_role: r }), "Fatto"); });
  if ($("#g-fid-on")) $("#g-fid-on").onclick = async () => { $("#g-fid-on").disabled = true; $("#g-fid-err").textContent = "";
    try { await FID.attiva(S.session, utenteDi(S.session)); toast(FID.nome() + " attivato"); draw(); } catch (e) { $("#g-fid-err").textContent = FID.errore(e); $("#g-fid-on").disabled = false; } };
  if ($("#g-fid-off")) $("#g-fid-off").onclick = async () => { if (!await domanda("Togliere " + FID.nome() + " da questo iPhone? Per entrare userai la password.")) return;
    FID.disattiva(); FID.sbloccato = true; toast(FID.nome() + " tolto"); draw(); };
  $$("[data-nvon]").forEach(c => c.onchange = () => { S.scelte.on[c.dataset.nvon] = c.checked; aggiornaConta(); });
  const alza = c => { c.style.height = "auto"; c.style.height = c.scrollHeight + "px"; };
  $$(".nv-txt").forEach(c => { alza(c); c.addEventListener("input", () => alza(c)); c.addEventListener("keydown", e => { if (e.key === "Enter") e.preventDefault(); }); });
  $$("[data-nvtx]").forEach(c => c.oninput = () => { S.scelte.testi[c.dataset.nvtx] = c.value; });
  $$("[data-nvx]").forEach(c => c.oninput = () => { S.scelte.extra[+c.dataset.nvx] = c.value; });
  $$("[data-nvxdel]").forEach(c => c.onchange = () => { S.scelte.extra.splice(+c.dataset.nvxdel, 1); draw(); });
  if ($("#nv-agg")) $("#nv-agg").onclick = () => { const t = $("#nv-nuova").value.trim(); if (!t) return; S.scelte.extra.push(t); draw(); };
  if ($("#nv-ante")) $("#nv-ante").onclick = () => { const n = novitaScelte(); if (!n.length) return toast("Nessuna novità scelta"); mostraNovita(VERSIONE, n, true); };
  $$("[data-acc]").forEach(r => r.onclick = () => { S.sub = "acc:" + r.dataset.acc; draw(); scrollTo(0, 0); });
  if ($("#acc-ren")) $("#acc-ren").onclick = () => { const m = S.sub.slice(4); act(() => rpc("pp_admin_rinomina", { g: g.id, member: m, nome: $("#acc-nome").value }), "Nome cambiato"); };
  if ($("#acc-mossa")) $("#acc-mossa").onclick = async () => { const m = S.sub.slice(4);
    if (await domanda("Togliere la mossa a questo giocatore? Alla prossima apertura dovrà sceglierne un'altra.", "Togli la mossa")) act(() => rpc("pp_admin_togli_mossa", { g: g.id, member: m }), "Mossa tolta"); };
  if ($("#dev-ril")) $("#dev-ril").onclick = async () => {
    const nv = novitaScelte();
    if (!await domanda(`Rilasciare la versione ${VERSIONE} a tutti${nv.length ? ` con ${nv.length} novità` : ", senza comunicare novità"}? Gli altri la ricevono alla prossima apertura dell'app.`)) return;
    try {
      const c = window.DEMO_HANDLER ? { ok: true } : await fetch(`v/${VERSIONE}/app.js`, { method: "HEAD", cache: "no-store" }).catch(() => null);
      if (!c || !c.ok) throw new Error(`La copia della versione ${VERSIONE} non è ancora online: riprova tra qualche minuto.`);
      await rpc("pp_rilascia", { v: VERSIONE, novita: nv }); S.dev.rilasciata = VERSIONE;
      S.dev.storico = [{ versione: VERSIONE, novita: nv, il: new Date().toISOString() }].concat((S.dev.storico || []).filter(r => r.versione !== VERSIONE));
      toast(`Versione ${VERSIONE} rilasciata`); draw(); }
    catch (e) { $("#dev-err").textContent = e.message; }
  };
  if ($("#dev-vista")) $("#dev-vista").onclick = () => { try { localStorage.setItem("pp-dev", (window.PP_BASE || "./") === "./" ? "0" : "1"); } catch (e) { } location.reload(); };
  if ($("#g-guida")) $("#g-guida").onclick = () => viewGuida(0);
  if ($("#g-copia")) $("#g-copia").onclick = async () => { try { await navigator.clipboard.writeText(LINK_APP); toast("Link copiato"); }
    catch (e) { const t = document.createElement("textarea"); t.value = LINK_APP; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); toast("Link copiato"); } catch (x) { toast("Non riesco a copiare: tieni premuto sul link"); } t.remove(); } };
  if ($("#g-condividi")) $("#g-condividi").onclick = () => navigator.share({ title: "Ping Pong", text: "Entra nella Gilda del ping pong!", url: LINK_APP }).catch(() => { });
  $$("[data-apv]").forEach(b => b.onclick = e => { e.stopPropagation(); act(() => rpc("pp_approva_vecchia", { mid: b.dataset.apv, ok: true }), "Partita approvata"); });
  $$("[data-apn]").forEach(b => b.onclick = async e => { e.stopPropagation(); if (await domanda("Rifiutare questa partita? Non conterà in classifica.")) act(() => rpc("pp_approva_vecchia", { mid: b.dataset.apn, ok: false }), "Partita rifiutata"); });
  $$("[data-annulla]").forEach(b => b.onclick = async () => { const mot = await domandaTesto("Annullare questa partita? Non conterà più in classifica, ma resterà visibile con il motivo.", "Motivo, es. «partita mai giocata»", "Annulla partita");
    if (mot) act(() => rpc("pp_annulla_partita", { mid: b.dataset.annulla, motivo: mot }), "Partita annullata"); });
  $$("[data-diario]").forEach(r => r.onclick = () => { S.sub = "diario"; draw(); scrollTo(0, 0); });
  $$("[data-sfo]").forEach(b => b.onclick = () => act(() => rpc("pp_set_sfotto", { si: b.dataset.sfo === "1" }), b.dataset.sfo === "1" ? "Beffe attive: che vinca il migliore!" : "Niente beffe su di te"));
  $$("[data-rea]").forEach(b => b.onclick = () => act(() => rpc("pp_reagisci", { mid: b.dataset.rmid, e: b.classList.contains("on") ? null : b.dataset.rea }), ""));
  $$("[data-it]").forEach(b => b.onclick = () => { S.ideaTipo = b.dataset.it; S.ideaBozza = $("#id-txt").value; draw(); });
  if ($("#id-txt")) $("#id-txt").oninput = e => S.ideaBozza = e.target.value;
  if ($("#id-send")) $("#id-send").onclick = async () => {
    const t = $("#id-txt").value.trim(); if (t.length < 3) return $("#id-err").textContent = "Scrivi la tua idea";
    $("#id-send").disabled = true;
    try { await rpc("pp_idea_invia", { g: g.id, tipo: S.ideaTipo || "idea", testo: t }); S.ideaBozza = ""; S.idee = null; toast("Grazie! Idea inviata"); draw(); }
    catch (e) { $("#id-err").textContent = e.message; $("#id-send").disabled = false; }
  };
  $$("[data-isa]").forEach(b => b.onclick = async () => { const id = b.dataset.isa;
    try { await rpc("pp_idea_rispondi", { iid: id, st: $(`[data-ist="${id}"]`).value, risp: $(`[data-iri="${id}"]`).value }); S.idee = null; toast("Risposta salvata"); draw(); }
    catch (e) { toast(e.message); } });
  $$("[data-sfondo-k]").forEach(b => b.onclick = () => { const k = b.dataset.sfondoK; sfondoAperto(k) ? scegliSfondo(k) : schedaImpresa(SFONDI.find(x => x[0] === k)[2], uid()); });
  $$("[data-tm]").forEach(b => b.onclick = () => { try { localStorage.setItem("pp-tema", b.dataset.tm); } catch (e) { } applicaAspetto(); draw(); });
  $$("[data-lu]").forEach(b => b.onclick = () => { try { localStorage.setItem("pp-luce", b.dataset.lu); } catch (e) { } applicaAspetto(); draw(); });
  if ($("#g-prof")) $("#g-prof").onclick = () => { S.profilo = !S.profilo; draw(); };
  $$("[data-avatar]").forEach(b => b.onclick = () => { if (b.disabled || !b.dataset.avatar) return; act(() => rpc("pp_set_avatar", { a: b.dataset.avatar }), "Mossa scelta"); });
  if ($("#g-me-s")) $("#g-me-s").onclick = () => act(() => rpc("pp_rename_me", { g: g.id, my_name: $("#g-me").value }), "Nome salvato");
  if ($("#g-save")) $("#g-save").onclick = () => act(() => rpc("pp_group_settings", { g: g.id, gname: $("#g-n").value, bo: null }), "Nome salvato");
  $$("[data-grp]").forEach(r => r.onclick = async () => { const x = S.groups.find(y => y.group_id === r.dataset.grp); if (!x || x.status !== "approved") return toast("Non sei ancora stato accettato");
    S.g = x; try { localStorage.setItem("pp-group", x.group_id); } catch (e) { } S.tab = "dash"; S.sub = null; await loadData(); draw(); });
  $$("[data-gsub]").forEach(r => r.onclick = () => { S.sub = r.dataset.gsub; draw(); scrollTo(0, 0); });
  $$("[data-gp]").forEach(r => r.onclick = () => { S.sub = "g:" + r.dataset.gp; draw(); scrollTo(0, 0); });
  if ($("#g-stat")) $("#g-stat").onclick = () => { S.tab = "classifica"; S.sub = $("#g-stat").dataset.stat; draw(); scrollTo(0, 0); };
  if ($("#g-out")) $("#g-out").onclick = async () => { if (!await domanda("Uscire da questo telefono?")) return; FID.disattiva(); S.session = null; saveSession(); render(); };
}

/* ---------- nessun gruppo: crea, oppure attesa dell'approvazione ---------- */
function viewCreate(back) {
  $("#tabs").hidden = true;
  if (!back) {   // nessun gruppo: i gruppi li crea solo l'amministratore, dalla scheda Gruppo
    $("#app").innerHTML = `<div class="hero"><img src="icons/icon-192.png" alt=""><h1>Ping Pong</h1><p class="hint">Non sei in nessun gruppo. Chiedi all'amministratore di invitarti.</p></div>
      <button class="btn pri wide" id="c-retry">Riprova</button><button class="btn danger wide" id="c-out">Esci</button>`;
    $("#c-retry").onclick = render;
    $("#c-out").onclick = () => { FID.disattiva(); S.session = null; saveSession(); render(); };
    return;
  }
  $("#app").innerHTML = `<div class="hero"><img src="icons/icon-192.png" alt=""><h1>Ping Pong</h1>${back ? "" : `<p class="hint">Non sei ancora in nessun gruppo.</p>`}</div>
    <div class="card"><h3>Crea un gruppo</h3><p class="hint">Ne diventi l'amministratore: inviti tu gli amici.</p>
      <label class="f"><span>Nome del gruppo</span><input id="c-g" maxlength="60" placeholder="es. Ping Pong del giovedì"></label>
      <label class="f"><span>Il tuo nome</span><input id="c-n" maxlength="40"></label>
      <p class="err" id="c-err"></p><button class="btn pri" style="width:100%" id="c-go">Crea il gruppo</button></div>
    ${back ? `<button class="btn wide" id="c-back">Annulla</button>` : `<button class="btn danger wide" id="c-out">Esci</button>`}`;
  if ($("#c-back")) $("#c-back").onclick = () => draw();
  if ($("#c-out")) $("#c-out").onclick = () => { FID.disattiva(); S.session = null; saveSession(); render(); };
  $("#c-go").onclick = async () => {
    const gn = $("#c-g").value.trim(), n = $("#c-n").value.trim();
    if (!gn || !n) return $("#c-err").textContent = "Scrivi il nome del gruppo e il tuo";
    try { const id = await rpc("pp_create_group", { gname: gn, my_name: n }); try { localStorage.setItem("pp-group", id); } catch (e) { } S.tab = "gruppo"; render(); }
    catch (e) { $("#c-err").textContent = /Solo l'amministratore/.test(e.message) ? "Chiedi a chi gestisce il gruppo di aggiungerti." : e.message; }
  };
}

/* ---------- giro principale ---------- */
async function render() {
  if (!S.session || (FID.attivo() && !FID.sbloccato)) return viewLogin();
  if (LINK && LINK.u && !viewLogin.tried && S.session.user && S.session.user.email !== toEmail(LINK.u)) { S.session = null; saveSession(); return viewLogin(); }
  $("#app").innerHTML = `<p class="empty" style="padding-top:40vh">Un attimo…</p>`;
  try {
    if (!S.session.user) { const u = await req("GET", "/auth/v1/user"); S.session.user = u; saveSession(); }
    if (!String(S.session.user.email || "").toLowerCase().endsWith(DOMINIO)) { S.session = null; saveSession(); return viewLogin(); }   // solo account del ping pong
    if (await sviluppo()) return;   // ricarica sulla versione giusta
    await loadGroups();
    if (!S.g) return viewCreate(false);
    try { localStorage.setItem("pp-group", S.g.group_id); } catch (e) { }
    const r = riprendi(); await loadData(); draw(); if (r) { window.scrollTo(0, r.y || 0); toast("App aggiornata ⚔️"); } assesta(); cercaCopia();
  } catch (e) {
    if (e.status === 401) return;
    $("#app").innerHTML = `<div class="hero"><img src="icons/icon-192.png" alt=""><h1>Ping Pong</h1><p class="hint">${esc(e.message)}</p></div><button class="btn pri wide" id="retry">Riprova</button>`;
    $("#retry").onclick = render;
  }
}
/* iPhone: all'avvio (o dopo la tastiera) la barra fissa può restare più in alto finché la pagina non si riassesta.
   Un minuscolo scorrimento e ritorno la rimette al suo posto, come succede toccando un tasto della barra. */
function assesta() {
  const y = window.scrollY;
  const su = () => { const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
    if (Math.abs(window.scrollY - y) > 2) return;   // la persona sta scorrendo: non disturbare
    window.scrollTo(0, y + 1); requestAnimationFrame(() => window.scrollTo(0, y)); };
  requestAnimationFrame(su); setTimeout(su, 250); setTimeout(su, 800);
}
window.addEventListener("pageshow", assesta);
window.addEventListener("orientationchange", () => setTimeout(assesta, 300));
document.addEventListener("focusout", e => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && setTimeout(() => { const a = document.activeElement; if (!a || !/INPUT|TEXTAREA|SELECT/.test(a.tagName)) assesta(); }, 150));
if (window.visualViewport) visualViewport.addEventListener("resize", () => { const a = document.activeElement; if (!a || !/INPUT|TEXTAREA|SELECT/.test(a.tagName)) assesta(); });
/* gesto «indietro» come su iPhone: si trascina dal bordo sinistro verso destra.
   La pagina segue il dito; superata una certa distanza si torna alla pagina precedente (come il tasto ‹ in alto). */
(function () {
  const BORDO = 28, SOGLIA = 90;
  let x0 = 0, y0 = 0, dx = 0, attivo = false, deciso = false, ombra = null;
  const app = () => document.getElementById("app");
  const bloccato = () => !document.getElementById("back") || document.querySelector(".foglio-ov, #guida-ov") ||
    (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
  const metti = (x, anim) => { const a = app(); if (!a) return;
    a.style.transition = anim ? "transform .22s ease-out" : "none"; a.style.transform = x ? `translateX(${x}px)` : "";
    if (ombra) { ombra.style.transition = anim ? "opacity .22s ease-out" : "none"; ombra.style.opacity = Math.max(0, .35 - x / innerWidth * .35); } };
  document.addEventListener("touchstart", e => {
    const t = e.touches[0]; attivo = false; deciso = false; dx = 0;
    if (e.touches.length !== 1 || t.clientX > BORDO || bloccato()) return;
    attivo = true; x0 = t.clientX; y0 = t.clientY;
  }, { passive: true });
  document.addEventListener("touchmove", e => {
    if (!attivo) return; const t = e.touches[0], mx = t.clientX - x0, my = t.clientY - y0;
    if (!deciso) { if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      if (Math.abs(my) > Math.abs(mx) || mx < 0) { attivo = false; return; }   // scorrimento in verticale: non è il gesto
      deciso = true; ombra = document.createElement("div"); ombra.className = "indietro-ombra"; document.body.appendChild(ombra); }
    dx = Math.max(0, mx); metti(dx, false); if (e.cancelable) e.preventDefault();
  }, { passive: false });
  const fine = () => {
    if (!attivo || !deciso) { attivo = false; return; } attivo = false;
    const o = ombra; ombra = null;
    if (dx > SOGLIA) { metti(innerWidth, true); setTimeout(() => { const b = document.getElementById("back"); if (b) b.click(); metti(0, false); if (o) o.remove(); }, 200); }
    else { ombra = o; metti(0, true); setTimeout(() => { if (o) o.remove(); ombra = null; }, 230); }
  };
  document.addEventListener("touchend", fine); document.addEventListener("touchcancel", fine);
})();

// niente zoom con due dita (il doppio tocco lo blocca touch-action nello stile, senza rallentare i tasti)
["gesturestart", "gesturechange"].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive: false }));
/* ---------- aggiornamento automatico ----------
   L'iPhone tiene l'app viva in memoria: tornandoci non si ricarica da sola. Quindi a ogni ritorno (e ogni 3 minuti)
   si confronta l'impronta di questa copia con quella sul sito. Se è diversa, si ricarica nel primo momento in cui non dà fastidio:
   sulla schermata di Face ID, oppure appena si torna nell'app. Altrimenti compare un avviso da toccare. */
let nuovaCopia = null, ultimoTocco = 0, tornato = Date.now(), cercando = false;
["touchstart", "pointerdown", "keydown"].forEach(ev => document.addEventListener(ev, () => { ultimoTocco = Date.now(); }, { passive: true, capture: true }));
async function cercaCopia() {
  if (window.DEMO_HANDLER || cercando || document.hidden) return;
  cercando = true;
  try {
    let base = window.PP_BASE || "./", v = 0;
    if (base !== "./") {   // gli amici seguono la versione rilasciata, lo sviluppatore l'ultima
      const r = await fetch(CONFIG.supabaseUrl + "/rest/v1/rpc/pp_versione", { method: "POST", body: "{}", cache: "no-store", headers: { apikey: CONFIG.supabaseKey, Authorization: "Bearer " + CONFIG.supabaseKey, "Content-Type": "application/json" } });
      v = r.ok ? await r.json() : 0;
      if (typeof v === "number" && v > VERSIONE) { nuovaCopia = "v" + v; try { localStorage.setItem("pp-ver", String(v)); } catch (e) { } }
    }
    if (!nuovaCopia) {
      const r = await fetch(base + "copia.txt", { cache: "no-store" }), c = r.ok ? (await r.text()).trim() : "";
      if (/^[0-9a-f]{12}$/.test(c) && c !== COPIA) nuovaCopia = c;
    }
  } catch (e) { } finally { cercando = false; }
  applicaCopia();
}
// già provato da poco con questa stessa copia? allora il sito non l'ha ancora distribuita ovunque: si aspetta, niente ricariche a ripetizione
const giaProvata = () => { try { const p = JSON.parse(sessionStorage.getItem("pp-copia") || "null"); return !!p && p.c === nuovaCopia && Date.now() - p.t < 10 * 60000; } catch (e) { return false; } };
function ricaricaCopia() {
  try {
    sessionStorage.setItem("pp-copia", JSON.stringify({ c: nuovaCopia, t: Date.now() }));
    sessionStorage.setItem("pp-torna", JSON.stringify({ tab: S.tab, sub: typeof S.sub === "string" ? S.sub : null, y: S.data ? window.scrollY : 0, t: Date.now() }));
  } catch (e) { }
  location.reload();
}
function staScrivendo() {   // qualcosa a metà: partita, torneo, idea, password, finestre aperte
  const a = document.activeElement;
  return !!(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) || !!document.querySelector(".foglio-ov, #guida-ov, #m-go, #t-go") || S.tab === "nuova" || !!S.risultatoT || !!S.ideaBozza
    || $$("#app input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([disabled]), #app textarea").some(x => x.value !== x.defaultValue);
}
function applicaCopia() {
  if (!nuovaCopia || giaProvata()) return;
  const serratura = document.querySelector(".lockscr");
  if (serratura) { const f = $("#l-fid"); if (f && !f.disabled) ricaricaCopia(); return; }   // schermata di Face ID, non ancora toccata: nessuno se ne accorge
  if (staScrivendo()) return;
  const appenaTornato = Date.now() - tornato < 6000 && ultimoTocco < tornato;
  if (!FID.attivo() && appenaTornato) return ricaricaCopia();
  if (!S.data || document.getElementById("avviso-ver")) return;   // con Face ID aperto ricaricare lo richiederebbe: decide la persona, oppure alla prossima chiusura
  const b = document.createElement("button"); b.id = "avviso-ver"; b.innerHTML = "⚔️ C'è un aggiornamento<br><b>Tocca per averlo subito</b>";
  b.onclick = ricaricaCopia; document.body.appendChild(b);
}
// dopo l'aggiornamento si torna dov'eravamo
function riprendi() {
  let r = null; try { r = JSON.parse(sessionStorage.getItem("pp-torna") || "null"); sessionStorage.removeItem("pp-torna"); } catch (e) { }
  if (!r || Date.now() - r.t > 5 * 60000) return null;
  if (r.tab && r.tab !== "nuova") { S.tab = r.tab; S.sub = r.sub; }
  return r;
}
setInterval(cercaCopia, 3 * 60000);
window.addEventListener("online", cercaCopia);
let nascostaDa = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { nascostaDa = Date.now(); return; }
  tornato = Date.now();
  if (FID.attivo() && FID.sbloccato && nascostaDa && Date.now() - nascostaDa > 60000) { FID.blocca(); S.data = null; S.conPw = false; render(); return cercaCopia(); }   // richiusa dopo 1 minuto in sottofondo
  if (S.data && S.session) loadData().then(() => { draw(); assesta(); }).catch(() => { }); else assesta();
  cercaCopia();
});
render();
