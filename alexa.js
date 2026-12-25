// Alexa mit der FuchsPlan-Familienliste verbinden: erzeugt eine 6-stellige Zahl (15 Minuten gültig),
// die man dem Skill sagt („Alexa, sag FuchsPlan, verbinde mit …“). Firestore: alexaPin/{zahl} = {code, exp}.
import { FIREBASE } from './config.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const ALPHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const WORDS = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun'];
const $app = document.getElementById('app');
const q = new URLSearchParams(location.search);
const demo = q.has('demo');
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = (s) => String(s || '').toUpperCase().split('').filter(c => ALPHA.includes(c)).join('');
const pretty = (c) => c.length === 8 ? c.slice(0, 4) + '-' + c.slice(4) : c;
const head = (sub) => `<div class="top"><img class="logo" src="icon-192.png" alt=""><div><h1>FuchsPlan</h1><div class="muted small">${sub}</div></div></div>`;
let timer = null;

function ask(code, err = '') {
  $app.innerHTML = head('Alexa verbinden') + `
  <div class="card"><p class="say">„Alexa, sag FuchsPlan, setze Milch auf die Liste“</p>
    <p class="center muted">Damit das klappt, verbinden wir Alexa einmal mit eurer Familienliste.</p></div>
  <form class="card" id="f"><h2>Euer Familien-Code</h2>
    <p class="muted small">Steht in der App unter Optionen → Familie (z. B. ABCD-2345).</p>
    <div class="row"><input id="cd" autocapitalize="characters" autocomplete="off" placeholder="ABCD-2345" value="${esc(pretty(code))}" aria-label="Familien-Code"><button class="btn" style="flex:none">Weiter</button></div>
    <p class="err small">${esc(err)}</p></form>
  <p class="center small"><a href="./">Zur Einkaufsliste</a></p>`;
  document.getElementById('f').onsubmit = (e) => {
    e.preventDefault(); const c = clean(document.getElementById('cd').value);
    if (c.length !== 8) return ask(code, 'Der Code hat 8 Zeichen.');
    localStorage.setItem('lf_code', c); history.replaceState(null, '', '?code=' + c); make(c);
  };
}

function show(code, pin, exp) {
  const spoken = pin.split('').map(d => WORDS[+d]).join(' ');
  $app.innerHTML = head('Alexa verbinden · Familie ' + esc(pretty(code))) + `
  <div class="card"><h2>1 · Skill aktivieren</h2>
    <p class="muted">In der Alexa-App nach <b>FuchsPlan</b> suchen und „Aktivieren“ tippen – oder einfach sagen: <b>„Alexa, öffne FuchsPlan“</b>.</p></div>
  <div class="card"><h2>2 · Diese Zahl sagen</h2>
    <div class="pin" aria-label="${esc(spoken)}">${pin.slice(0, 3)} ${pin.slice(3)}</div>
    <p class="center muted small" id="left"></p>
    <div class="ex">„Alexa, sag FuchsPlan, verbinde mit ${esc(spoken)}“</div>
    <p class="center"><button class="btn ghost small" id="new">Neue Zahl</button></p></div>
  <div class="card"><h2>3 · Fertig – ab jetzt</h2>
    <div class="ex">„Alexa, sag FuchsPlan, setze Milch und Brot auf die Liste“</div>
    <div class="ex">„Alexa, frag FuchsPlan, was auf der Liste steht“</div>
    <p class="hint">Alexa schreibt in eure FuchsPlan-Familienliste. Android: Optionen → „Liste: Alexa oder eigene“ → <b>Eigene Liste</b>, dann sehen alle dieselbe Liste.</p></div>
  <p class="center small"><a href="./?code=${esc(code)}">Zur Einkaufsliste</a></p>`;
  document.getElementById('new').onclick = () => make(code);
  clearInterval(timer);
  const tick = () => { const s = Math.max(0, Math.round((exp - Date.now()) / 1000)); const el = document.getElementById('left'); if (!el) return clearInterval(timer);
    el.textContent = s > 0 ? `gültig noch ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} Minuten` : 'abgelaufen – bitte „Neue Zahl“ tippen'; };
  tick(); timer = setInterval(tick, 1000);
}

async function make(code) {
  $app.innerHTML = head('Alexa verbinden') + `<div class="card"><p class="center">Erzeuge Zahl …</p></div>`;
  const exp = Date.now() + 15 * 60 * 1000;
  if (demo) return show(code, '471123', exp);
  try {
    const [app, au, fs] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
    const a = app.initializeApp(FIREBASE);
    const auth = au.getAuth(a), db = fs.getFirestore(a);
    await new Promise(r => { const off = au.onAuthStateChanged(auth, () => { off(); r(); }); });
    if (!auth.currentUser) await au.signInAnonymously(auth);
    const fam = await fs.getDoc(fs.doc(db, 'einkauf', code));
    if (!fam.exists()) return ask(code, 'Diesen Familien-Code gibt es nicht.');
    for (let i = 0; i < 5; i++) {
      const r = new Uint32Array(1); crypto.getRandomValues(r);
      const pin = String(100000 + (r[0] % 900000));
      const ref = fs.doc(db, 'alexaPin', pin);
      if ((await fs.getDoc(ref)).exists()) { const old = (await fs.getDoc(ref)).data(); if ((old.exp || 0) > Date.now()) continue; }
      await fs.setDoc(ref, { code, exp });
      return show(code, pin, exp);
    }
    ask(code, 'Gerade keine Zahl frei – bitte nochmal versuchen.');
  } catch (e) { ask(code, 'Ging nicht: ' + (e.message || e) + ' (Firestore-Regeln aktuell?)'); }
}

const code = clean(q.get('code') || localStorage.getItem('lf_code') || '');
code.length === 8 ? make(code) : ask('');
