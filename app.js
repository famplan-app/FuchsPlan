// FuchsPlan fürs iPhone (und jeden Browser): die Familienliste – eigene Liste oder gespiegelte Alexa-Liste.
// Gleiche Daten wie die Android-App: Firestore einkauf/{code}, Felder d (Schlüssel → Text) und ts (Zeitstempel).
import { FIREBASE } from './config.js';
import { categorize, itemKey, qty, CATS } from './cat.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const ALPHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const DELETED = 'null';
const $app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = (s) => String(s || '').toUpperCase().split('').filter(c => ALPHA.includes(c)).join('');
const pretty = (c) => c.length === 8 ? c.slice(0, 4) + '-' + c.slice(4) : c;
const LS = { get: (k, d = '') => localStorage.getItem('lf_' + k) ?? d, set: (k, v) => v == null ? localStorage.removeItem('lf_' + k) : localStorage.setItem('lf_' + k, v) };

let fb = null;          // { auth, db, fs, au }
let user = null;
let code = clean(new URLSearchParams(location.search).get('code') || LS.get('code'));
let data = { d: {}, ts: {} };
let unsub = null;
let msg = '';
const demo = new URLSearchParams(location.search).has('demo');

// ---------- Alexa-Spiegel ----------
// Führt die Familie ihre Liste bei Alexa, legt ein Android-Handy mit Alexa sie unter d.alexa ab.
// Änderungen von hier gehen als Aufträge unter d["req:<gerät>"]; das Handy führt sie bei Alexa aus (d.reqDone).
let devId = LS.get('dev'); if (!devId) { devId = 'web' + Date.now().toString(36) + Math.floor(1000 + Math.random() * 9000); LS.set('dev', devId); }
const mirrorOn = () => data.d.listMode === 'alexa';
const reqId = () => Date.now().toString(36) + Math.floor(1000 + Math.random() * 9000);
function myReqs() {
  const done = new Set(String(data.d.reqDone || '').split(',').filter(Boolean));
  return parse('req:' + devId, []).filter(q => !done.has(q.r));
}
function sendReqs(add) { put({ ['req:' + devId]: JSON.stringify([...myReqs(), ...add].slice(-200)) }); }
const req = (op, it, extra = {}) => ({ r: reqId(), op, id: it ? it.id : '', n: it ? it.name : '', to: '', t: Date.now(), ...extra });
function mirrorItems() {
  let l = parse('alexa', []).map(o => ({ id: o.id, name: o.n, c: !!o.c, v: o.v || 1 }));
  myReqs().sort((a, b) => a.t - b.t).forEach(q => {
    const hit = (i) => i.id === q.id || (String(q.id).startsWith('m') && itemKey(i.name) === itemKey(q.n));
    if (q.op === 'add') { if (!l.some(i => !i.c && itemKey(i.name) === itemKey(q.n))) l = [...l, { id: 'm' + q.r, name: q.n, c: false, v: 1 }]; }
    else if (q.op === 'done') l = l.map(i => hit(i) ? { ...i, c: true } : i);
    else if (q.op === 'undo') l = l.map(i => hit(i) ? { ...i, c: false } : i);
    else if (q.op === 'del') l = l.filter(i => !hit(i));
    else if (q.op === 'ren') l = l.map(i => hit(i) ? { ...i, name: q.to } : i);
  });
  return l;
}

// ---------- Daten lesen ----------
function parse(k, def) { try { const v = data.d[k]; return v && v !== DELETED ? JSON.parse(v) : def; } catch { return def; } }
function model() {
  const d = data.d;
  const items = mirrorOn() ? mirrorItems() : Object.keys(d).filter(k => k.startsWith('item:') && d[k] !== DELETED).map(k => {
    try { const o = JSON.parse(d[k]); return { id: k.slice(5), name: o.n, c: !!o.c, v: o.v || 1 }; } catch { return null; }
  }).filter(Boolean).sort((a, b) => a.id.localeCompare(b.id));
  const custom = parse('areas', []);
  const areas = [...CATS.map(c => ({ id: c.id, title: c.title, emoji: c.emoji })), ...custom];
  const over = parse('overrides', {});
  const notes = parse('notes', {});
  const groups = parse('groups', {});
  const order = parse('shopOrder', []);
  const shops = Object.keys(d).filter(k => k.startsWith('shop:') && d[k] !== DELETED).map(k => { try { return JSON.parse(d[k]); } catch { return null; } })
    .filter(s => s && !s.assortment).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  return { items, areas, custom, over, notes, groups, shops };
}
function areaOf(m, it) {
  const o = m.over[itemKey(it.name)];
  if (o && m.areas.some(a => a.id === o)) return o;
  return categorize(qty(it.name)[1]);
}

// ---------- Daten schreiben (wie die App: Schlüssel + Zeitstempel, letzter gewinnt) ----------
async function put(changes) {
  const now = Date.now(), ts = {};
  Object.keys(changes).forEach(k => { ts[k] = now; data.d[k] = changes[k]; data.ts[k] = now; });
  render();
  if (demo) return;
  try { await fb.fs.setDoc(fb.fs.doc(fb.db, 'einkauf', code), { d: changes, ts }, { merge: true }); }
  catch (e) { msg = 'Speichern ging nicht: ' + e.message; render(); }
}
const itemJson = (it) => JSON.stringify({ n: it.name, c: it.c, v: it.v });
function addText(text) {
  const parts = text.trim().split(/\s*(?:,|\bund\b)\s*/i).filter(Boolean);
  if (mirrorOn()) { if (parts.length) sendReqs(parts.map(p => req('add', null, { n: p.charAt(0).toUpperCase() + p.slice(1) }))); return; }
  const ch = {};
  parts.forEach((p, i) => {
    const id = 'o' + (Date.now() + i).toString(36) + Math.floor(100 + Math.random() * 900);
    ch['item:' + id] = itemJson({ name: p.charAt(0).toUpperCase() + p.slice(1), c: false, v: 1 });
  });
  if (parts.length) put(ch);
}
const toggle = (it) => mirrorOn() ? sendReqs([req(it.c ? 'undo' : 'done', it)]) : put({ ['item:' + it.id]: itemJson({ ...it, c: !it.c, v: it.v + 1 }) });
function setQty(it, n) {
  const [, base] = qty(it.name); n = Math.max(1, Math.min(99, n));
  if (mirrorOn()) return sendReqs([req('ren', it, { to: n > 1 ? n + 'x ' + base : base })]);
  put({ ['item:' + it.id]: itemJson({ ...it, name: n > 1 ? n + 'x ' + base : base, v: it.v + 1 }) });
}
function clearDone(m) { if (mirrorOn()) return sendReqs(m.items.filter(i => i.c).map(i => req('del', i))); const ch = {}; m.items.filter(i => i.c).forEach(i => { ch['item:' + i.id] = DELETED; }); put(ch); }

// ---------- Ansichten ----------
const logo = `<img class="logo" src="icon-192.png" alt="">`;
const head = (sub) => `<div class="top">${logo}<div><h1>FuchsPlan</h1><div class="muted small">${sub}</div></div></div>`;

function viewSetup() {
  $app.innerHTML = head('Dein schlauer Weg durch jeden Laden.') + `<div class="card"><h2>Noch nicht eingerichtet</h2>
  <p class="muted">Der Admin muss einmal den Firebase-Web-Zugang in <code>config.js</code> eintragen.</p></div>`;
}
function viewLogin() {
  $app.innerHTML = head('Deine Einkaufsliste – sortiert nach deinem Markt.') + `
  <form class="card" id="login"><h2>Anmelden</h2>
    <p class="muted small">Mit demselben Konto wie in der Android-App – oder ohne Konto, nur mit dem Familien-Code.</p>
    <p class="small"><a href="start/">🦊 Was ist FuchsPlan?</a></p>
    <label for="em">E-Mail</label><input id="em" type="email" autocomplete="username" required>
    <label for="pw">Passwort</label><input id="pw" type="password" autocomplete="current-password" required>
    <p class="err small">${esc(msg)}</p>
    <div class="row"><button class="btn" type="submit">Anmelden</button><button class="btn ghost" type="button" id="anon">Ohne Konto</button></div>
    <p class="small"><a href="#" id="forgot">Passwort vergessen?</a></p>
  </form>`;
  document.getElementById('login').onsubmit = async (e) => {
    e.preventDefault(); msg = '';
    try { await fb.au.signInWithEmailAndPassword(fb.auth, em.value.trim(), pw.value); }
    catch (err) { msg = 'Anmelden ging nicht – E-Mail oder Passwort prüfen.'; viewLogin(); }
  };
  document.getElementById('anon').onclick = () => fb.au.signInAnonymously(fb.auth).catch(e => { msg = e.message; viewLogin(); });
  document.getElementById('forgot').onclick = async (e) => {
    e.preventDefault(); const m = em.value.trim(); if (!m) { msg = 'Erst die E-Mail eintragen.'; return viewLogin(); }
    try { await fb.au.sendPasswordResetEmail(fb.auth, m); msg = 'Mail zum Zurücksetzen ist unterwegs.'; } catch { msg = 'Ging nicht – E-Mail prüfen.'; }
    viewLogin();
  };
}
function viewCode() {
  $app.innerHTML = head('Mit der Familie verbinden') + `
  <form class="card" id="join"><h2>Familien-Code</h2>
    <p class="muted small">Steht in der Android-App unter Optionen → Familie (z. B. ABCD-2345).</p>
    <label for="cd">Code</label><input id="cd" autocapitalize="characters" autocomplete="off" placeholder="ABCD-2345" value="${esc(pretty(code))}">
    <p class="err small">${esc(msg)}</p>
    <button class="btn" type="submit">Verbinden</button>
  </form>`;
  document.getElementById('join').onsubmit = (e) => {
    e.preventDefault(); const c = clean(cd.value);
    if (c.length !== 8) { msg = 'Der Code hat 8 Zeichen.'; return viewCode(); }
    code = c; LS.set('code', c); msg = ''; listen();
  };
}

function render() {
  if (!code) return viewCode();
  const m = model();
  const shopId = LS.get('shop');
  const shop = m.shops.find(s => s.id === shopId);
  const orderIdx = (id) => { const o = shop ? shop.order : CATS.map(c => c.id); const i = o.indexOf(id); return i < 0 ? 999 : i; };
  const byArea = {};
  m.items.forEach(it => { const a = areaOf(m, it); (byArea[a] = byArea[a] || []).push(it); });
  const areaIds = Object.keys(byArea).sort((a, b) => orderIdx(a) - orderIdx(b));
  const open = m.items.filter(i => !i.c).length;
  const done = m.items.length - open;
  const area = (id) => m.areas.find(a => a.id === id) || { title: id, emoji: '🛒' };
  const row = (it) => {
    const [n, base] = qty(it.name); const note = m.notes[it.id]; const grp = m.groups[it.id];
    return `<div class="item ${it.c ? 'done' : ''}">
      <button class="chk" data-t="${esc(it.id)}" aria-label="${esc(base)} ${it.c ? 'wieder offen' : 'abhaken'}" aria-pressed="${it.c}">${it.c ? '✓' : ''}</button>
      <span class="name">${esc(base)}${grp ? ` <span class="muted small">· ${esc(grp)}</span>` : ''}${note ? `<span class="note">📝 ${esc(note)}</span>` : ''}</span>
      ${it.c ? '' : `<span class="qty"><button data-m="${esc(it.id)}" aria-label="weniger">−</button><b>${n}</b><button data-p="${esc(it.id)}" aria-label="mehr">+</button></span>`}
    </div>`;
  };
  $app.innerHTML = head(`${open} offen · Familie ${esc(pretty(code))}`) +
    (msg ? `<p class="err small">${esc(msg)}</p>` : '') +
    (mirrorOn() ? `<p class="muted small">🗣️ Eure Liste läuft über Alexa. Änderungen hier kommen bei Alexa an, sobald FuchsPlan auf einem Android-Handy mit Alexa offen ist.${myReqs().length ? ' · ' + myReqs().length + ' wartet' : ''}</p>` : '') +
    (m.shops.length ? `<div class="card"><div class="muted small" style="margin-bottom:8px">Ich bin gerade bei …</div><div class="chips">
      <button class="chip" data-shop="" aria-pressed="${!shop}">✖ Kein Markt</button>
      ${m.shops.map(s => `<button class="chip" data-shop="${esc(s.id)}" aria-pressed="${shop && shop.id === s.id}">${esc(s.name)}</button>`).join('')}
    </div></div>` : '') +
    (m.items.length === 0 ? `<div class="card"><h2>Die Liste ist leer</h2><p class="muted">Unten eintippen, z. B. „Apfel und Brot“.</p>
      <p class="hint">Damit Android und iPhone dieselbe Liste sehen: in der Android-App Optionen → „Liste: Alexa oder eigene“ → Eigene Liste.</p></div>` : '') +
    areaIds.map(a => { const list = byArea[a].sort((x, y) => x.c - y.c); const ar = area(a);
      return `<section class="card area"><h2><span aria-hidden="true">${esc(ar.emoji)}</span>${esc(ar.title)} <span class="muted small">(${list.filter(i => !i.c).length})</span></h2>${list.map(row).join('')}</section>`; }).join('') +
    (done ? `<p class="center"><button class="btn ghost small" id="clear">${done} erledigte entfernen</button></p>` : '') +
    `<p class="center small muted"><a href="siri.html?code=${esc(code)}">🎙️ Mit Siri hinzufügen</a> · <a href="#" id="out">Abmelden</a> · <a href="#" id="other">Anderer Code</a></p>
    <div class="add"><form id="add"><input id="txt" placeholder="Was fehlt? z. B. Milch, Brot" autocomplete="off" enterkeyhint="send" aria-label="Neuer Eintrag"><button class="btn" aria-label="Hinzufügen">＋</button></form></div>`;
  const find = (id) => m.items.find(i => i.id === id);
  $app.querySelectorAll('[data-t]').forEach(b => b.onclick = () => toggle(find(b.dataset.t)));
  $app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const it = find(b.dataset.p); setQty(it, qty(it.name)[0] + 1); });
  $app.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { const it = find(b.dataset.m); setQty(it, qty(it.name)[0] - 1); });
  $app.querySelectorAll('[data-shop]').forEach(b => b.onclick = () => { LS.set('shop', b.dataset.shop || null); render(); });
  const c = document.getElementById('clear'); if (c) c.onclick = () => clearDone(m);
  document.getElementById('add').onsubmit = (e) => { e.preventDefault(); const t = txt.value; txt.value = ''; addText(t); setTimeout(() => document.getElementById('txt')?.focus(), 0); };
  document.getElementById('out').onclick = (e) => { e.preventDefault(); if (unsub) unsub(); if (!demo) fb.au.signOut(fb.auth); };
  document.getElementById('other').onclick = (e) => { e.preventDefault(); if (unsub) unsub(); code = ''; LS.set('code', null); viewCode(); };
}

// ---------- Live-Abgleich ----------
function listen() {
  if (unsub) unsub();
  if (demo) { render(); return; }
  unsub = fb.fs.onSnapshot(fb.fs.doc(fb.db, 'einkauf', code), (s) => {
    if (!s.exists()) { msg = 'Diesen Code gibt es nicht.'; code = ''; LS.set('code', null); return viewCode(); }
    const v = s.data(); data = { d: v.d || {}, ts: v.ts || {} }; msg = ''; render();
  }, (e) => { msg = 'Keine Verbindung: ' + e.message; render(); });
}

async function start() {
  if (demo) {
    code = 'DEMO2345';
    const it = (id, n, c = false) => ['item:' + id, JSON.stringify({ n, c, v: 1 })];
    data.d = Object.fromEntries([it('o1', 'Bananen'), it('o2', '2x Milch'), it('o3', 'Vollkornbrot'), it('o4', 'TK Brokkoli'), it('o5', 'Spülmittel'), it('o6', 'Käse', true),
      ['shop:s1', JSON.stringify({ id: 's1', name: 'Netto', order: ['BACKWAREN', 'OBST_GEMUESE', 'MOLKEREI', 'TIEFKUEHL', 'HAUSHALT'] })], ['shopOrder', '["s1"]'], ['notes', '{"o3":"geschnitten"}']]);
    return listen();
  }
  if (!FIREBASE) return viewSetup();
  const [app, au, fs] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
  const a = app.initializeApp(FIREBASE);
  fb = { auth: au.getAuth(a), db: fs.getFirestore(a), fs, au };
  au.onAuthStateChanged(fb.auth, (u) => { user = u; if (!u) { if (unsub) unsub(); unsub = null; return viewLogin(); } code ? listen() : viewCode(); });
}
start();
if ('serviceWorker' in navigator && !demo) navigator.serviceWorker.register('sw.js').catch(() => {});
