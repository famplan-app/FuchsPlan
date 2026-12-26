// Siri-Kurzbefehl fürs iPhone: „Hey Siri, FuchsPlan“ → Diktat → diese Seite trägt es in die Familienliste ein.
// Aufruf: siri.html?code=ABCD2345&t=Milch%20und%20Brot   (ohne t: Einrichtung)
// Schreibt genau wie die iPhone-Web-App: Firestore einkauf/{code}, d["item:<id>"] + ts["item:<id>"].
import { FIREBASE } from './config.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const ALPHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const BASE = 'https://famplan-app.github.io/FuchsPlan/siri.html';
const $app = document.getElementById('app');
const q = new URLSearchParams(location.search);
const demo = q.has('demo');
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = (s) => String(s || '').toUpperCase().split('').filter(c => ALPHA.includes(c)).join('');
const pretty = (c) => c.length === 8 ? c.slice(0, 4) + '-' + c.slice(4) : c;
const head = (sub) => `<div class="top"><img class="logo" src="icon-192.png" alt=""><div><h1>FuchsPlan</h1><div class="muted small">${sub}</div></div></div>`;

/** „Milch und Brot, 2 Eier“ → ["Milch", "Brot", "2 Eier"] (wie in der App) */
export function split(text) {
  return String(text || '').replace(/[.!?]+$/, '').trim()
    .split(/\s*(?:,|;|\bund\b|\bsowie\b)\s*/i).map(s => s.trim()).filter(Boolean)
    .map(p => p.charAt(0).toUpperCase() + p.slice(1));
}

async function add(code, parts) {
  const [app, au, fs] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
  const a = app.initializeApp(FIREBASE);
  const auth = au.getAuth(a), db = fs.getFirestore(a);
  // angemeldet bleiben (Safari merkt es sich); sonst ohne Konto, wie „Ohne Konto“ in der Web-App
  await new Promise(r => { const off = au.onAuthStateChanged(auth, () => { off(); r(); }); });
  if (!auth.currentUser) await au.signInAnonymously(auth);
  const ref = fs.doc(db, 'einkauf', code);
  const snap = await fs.getDoc(ref);
  if (!snap.exists()) throw new Error('Diesen Familien-Code gibt es nicht.');
  const now = Date.now(), d = {}, ts = {};
  const doc = snap.data().d || {};
  if (doc.listMode === 'alexa') {
    // Familie nutzt Alexa: Auftrag an das Alexa-Handy (wie die Web-App)
    let dev = localStorage.getItem('lf_dev'); if (!dev) { dev = 'web' + now.toString(36) + Math.floor(1000 + Math.random() * 9000); localStorage.setItem('lf_dev', dev); }
    const doneSet = new Set(String(doc.reqDone || '').split(',').filter(Boolean));
    let mine = []; try { mine = JSON.parse(doc['req:' + dev] || '[]').filter(q => !doneSet.has(q.r)); } catch {}
    parts.forEach((p, i) => mine.push({ r: (now + i).toString(36) + Math.floor(1000 + Math.random() * 9000), op: 'add', id: '', n: p, to: '', t: now + i }));
    d['req:' + dev] = JSON.stringify(mine.slice(-200)); ts['req:' + dev] = now;
    return fs.setDoc(ref, { d, ts }, { merge: true });
  }
  parts.forEach((p, i) => {
    const id = 'o' + (now + i).toString(36) + Math.floor(100 + Math.random() * 900);
    d['item:' + id] = JSON.stringify({ n: p, c: false, v: 1 }); ts['item:' + id] = now;
  });
  await fs.setDoc(ref, { d, ts }, { merge: true });
}

function done(code, parts) {
  $app.innerHTML = head('Familie ' + esc(pretty(code))) + `<div class="card"><div class="big">✅</div>
    <p class="ok">${parts.length === 1 ? 'Ist drauf!' : 'Sind drauf!'}</p>
    <div class="items">${parts.map(p => `<span>${esc(p)}</span>`).join('')}</div>
    <p class="center muted small">Die ganze Familie sieht es sofort – auch in der Android-App.</p>
    <p class="center"><a class="btn ghost small" href="./?code=${esc(code)}">Liste ansehen</a></p></div>`;
}

function setup(code, err = '') {
  const url = code ? `${BASE}?code=${code}&t=` : '';
  $app.innerHTML = head('Mit Siri auf die Einkaufsliste') + `
  <div class="card"><p class="say">„Hey Siri, FuchsPlan“</p>
    <p class="center muted">Siri fragt: <b>Was soll drauf?</b> – du sagst z. B. <b>„Milch und Brot“</b>. Fertig, es steht bei der ganzen Familie auf der Liste.</p></div>
  <form class="card" id="f"><h2>1 · Euer Familien-Code</h2>
    <p class="muted small">Steht in der App unter Optionen → Familie (z. B. ABCD-2345).</p>
    <div class="row"><input id="cd" autocapitalize="characters" autocomplete="off" placeholder="ABCD-2345" value="${esc(pretty(code))}" aria-label="Familien-Code"><button class="btn" style="flex:none">OK</button></div>
    <p class="err small">${esc(err)}</p></form>
  ${code ? `<div class="card"><h2>2 · Kurzbefehl anlegen (einmalig, 2 Minuten)</h2>
    <ol class="steps">
      <li><div>App <b>Kurzbefehle</b> öffnen → oben rechts <b>＋</b>.</div></li>
      <li><div>Aktion <span class="act">Nach Eingabe fragen</span> hinzufügen (Suche: „Eingabe“). Als Frage eintragen: <b>Was soll drauf?</b></div></li>
      <li><div>Aktion <span class="act">URL codieren</span> hinzufügen – sie nimmt automatisch die <span class="var">Angegebene Eingabe</span>.</div></li>
      <li><div>Aktion <span class="act">URL öffnen</span> hinzufügen und dort diesen Link einsetzen, am Ende den blauen Baustein <span class="var">URL-codierter Text</span> anhängen:
        <div class="url" id="u">${esc(url)}<span class="var">URL-codierter Text</span></div>
        <button class="btn small" type="button" id="cp">Link kopieren</button> <span class="small muted" id="cpm"></span></div></li>
      <li><div>Oben auf den Namen tippen und den Kurzbefehl <b>FuchsPlan</b> nennen. Fertig!</div></li>
    </ol>
    <p class="hint">Jetzt einfach sagen: <b>„Hey Siri, FuchsPlan“</b>. Tipp: Kurzbefehl auch auf den Home-Bildschirm legen (Teilen → Zum Home-Bildschirm).</p></div>
  <div class="card"><h2>3 · Ausprobieren</h2><p class="muted small">So sieht es aus, wenn Siri „Milch und Brot“ schickt:</p>
    <p><a class="btn ghost small" href="${esc(url)}Milch%20und%20Brot&demo=1">Probe ansehen (trägt nichts ein)</a></p></div>` : ''}
  <p class="center small"><a href="./">Zur Einkaufsliste</a> · <a href="start/">Was ist FuchsPlan?</a></p>`;
  document.getElementById('f').onsubmit = (e) => {
    e.preventDefault(); const c = clean(document.getElementById('cd').value);
    if (c.length !== 8) return setup(code, 'Der Code hat 8 Zeichen.');
    localStorage.setItem('lf_code', c); history.replaceState(null, '', '?code=' + c); setup(c);
  };
  const cp = document.getElementById('cp');
  if (cp) cp.onclick = async () => {
    try { await navigator.clipboard.writeText(url); document.getElementById('cpm').textContent = '✓ kopiert'; }
    catch { document.getElementById('cpm').textContent = 'Bitte lange drücken und kopieren'; }
  };
}

async function main() {
  const code = clean(q.get('code') || localStorage.getItem('lf_code') || '');
  const parts = split(q.get('t'));
  if (!parts.length || code.length !== 8) return setup(code.length === 8 ? code : '', q.has('t') && !parts.length ? 'Siri hat nichts verstanden – bitte nochmal versuchen.' : '');
  if (demo) return done(code, parts);
  $app.innerHTML = head('Familie ' + esc(pretty(code))) + `<div class="card"><div class="big">🦊</div><p class="ok">Trage ein …</p>
    <div class="items">${parts.map(p => `<span>${esc(p)}</span>`).join('')}</div></div>`;
  try { await add(code, parts); localStorage.setItem('lf_code', code); done(code, parts); }
  catch (e) {
    $app.innerHTML = head('Familie ' + esc(pretty(code))) + `<div class="card"><div class="big">⚠️</div><p class="ok">Hat nicht geklappt</p>
      <p class="center err">${esc(e.message || e)}</p><p class="center muted small">Internet an? Code richtig? Dann einfach nochmal „Hey Siri, FuchsPlan“.</p>
      <p class="center"><a class="btn ghost small" href="siri.html?code=${esc(code)}">Einrichtung ansehen</a></p></div>`;
  }
}
main();
