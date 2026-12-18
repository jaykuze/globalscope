// Global Scope chat: a side bar of rooms (Guest, Local nearby, every state and its top 10 cities)
// plus a ticker along the bottom showing the busiest room. Messages live in Firebase (free plan).
// Safety: Google sign-in with nicknames only, 18+ to chat, location on for Local,
// no links/phone numbers/emails, a word filter, report and block buttons, admin delete and ban.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import { getFirestore, collection, doc, getDoc, setDoc, addDoc, deleteDoc, query, where, orderBy, limit, onSnapshot, getDocs,
  serverTimestamp, writeBatch, Timestamp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

const FIREBASE = window.GS_FIREBASE || {};
const MONITOR = (window.GS_CHAT_MONITOR || '').replace(/\/$/, '');   // the AI monitor's address, once it's switched on
const STATES = {AL:"Alabama",AK:"Alaska",AZ:"Arizona",AR:"Arkansas",CA:"California",CO:"Colorado",CT:"Connecticut",DE:"Delaware",DC:"District of Columbia",FL:"Florida",GA:"Georgia",HI:"Hawaii",ID:"Idaho",IL:"Illinois",IN:"Indiana",IA:"Iowa",KS:"Kansas",KY:"Kentucky",LA:"Louisiana",ME:"Maine",MD:"Maryland",MA:"Massachusetts",MI:"Michigan",MN:"Minnesota",MS:"Mississippi",MO:"Missouri",MT:"Montana",NE:"Nebraska",NV:"Nevada",NH:"New Hampshire",NJ:"New Jersey",NM:"New Mexico",NY:"New York",NC:"North Carolina",ND:"North Dakota",OH:"Ohio",OK:"Oklahoma",OR:"Oregon",PA:"Pennsylvania",RI:"Rhode Island",SC:"South Carolina",SD:"South Dakota",TN:"Tennessee",TX:"Texas",UT:"Utah",VT:"Vermont",VA:"Virginia",WA:"Washington",WV:"West Virginia",WI:"Wisconsin",WY:"Wyoming"};
const CITIES = window.STATE_CITIES || {};
// the nations whose videos show on the Global page, each with its own room
const COUNTRIES = {"US": "United States", "CN": "China", "DE": "Germany", "JP": "Japan", "GB": "United Kingdom", "IN": "India", "FR": "France", "RU": "Russia", "IT": "Italy", "BR": "Brazil", "CA": "Canada", "KR": "South Korea", "MX": "Mexico", "AU": "Australia", "ES": "Spain", "TR": "Türkiye", "ID": "Indonesia", "NL": "Netherlands", "SA": "Saudi Arabia", "CH": "Switzerland", "IE": "Ireland", "ZA": "South Africa", "NG": "Nigeria", "PH": "Philippines", "UA": "Ukraine", "IL": "Israel", "IR": "Iran", "VE": "Venezuela", "CO": "Colombia"};
const RADII = [10, 15, 20, 25];
const MI = 1609.344;

// ---------- small helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slug = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const store = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
function tag(uid) { let h = 0; for (const c of uid) h = (h * 31 + c.charCodeAt(0)) >>> 0; return String(h % 10000).padStart(4, '0'); }
function ago(ts) {
  const t = ts?.toMillis ? ts.toMillis() : Date.now(); const s = Math.max(0, (Date.now() - t) / 1000);
  return s < 60 ? 'now' : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`;
}
function roomName(id) {
  if (id === 'guest') return 'Guest room';
  if (id === 'local') return 'Local (nearby)';
  let c = id.match(/^cn-([A-Z]{2})$/); if (c) return COUNTRIES[c[1]] || c[1];
  let m = id.match(/^st-([A-Z]{2})$/); if (m) return STATES[m[1]] || m[1];
  m = id.match(/^ct-([A-Z]{2})-(.+)$/);
  if (m) { const c = (CITIES[m[1]] || []).find(x => slug(x) === m[2]); return `${c || m[2]}, ${m[1]}`; }
  return id;
}

// ---------- safety filters ----------
const LINK_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|gg|me|ly|co|app|xyz|tv|link)\b|@[a-z0-9_.]{3,}\b|\b[\w.+-]+@[\w-]+\.[\w.]+\b|(\+?\d[\s().-]?){9,})/i;
const BAD = ['fuck','shit','bitch','cunt','dick','pussy','cock','whore','slut','fag','faggot','nigger','nigga','retard','kike','spic','chink','tranny','rape','kys'];
const BAD_RE = new RegExp(`\\b(${BAD.join('|')})\\w*`, 'gi');
const SLUR_RE = /\b(nigger|nigga|fag|faggot|kike|spic|chink|tranny|kys)\w*/i;
const mask = s => s.replace(BAD_RE, w => w[0] + '*'.repeat(w.length - 1));

// ---------- geohash (for the Local room) ----------
const B32 = '0123456789bcdefghjkmnpqrstuvwxyz';
function geohash(lat, lng, p) {
  let latR = [-90, 90], lngR = [-180, 180], h = '', bit = 0, ch = 0, even = true;
  while (h.length < p) {
    const r = even ? lngR : latR, v = even ? lng : lat, mid = (r[0] + r[1]) / 2;
    if (v >= mid) { ch = ch * 2 + 1; r[0] = mid; } else { ch = ch * 2; r[1] = mid; }
    even = !even; if (++bit === 5) { h += B32[ch]; bit = 0; ch = 0; }
  }
  return h;
}
function ghCenter(h) {
  let latR = [-90, 90], lngR = [-180, 180], even = true;
  for (const c of h) { const n = B32.indexOf(c); for (let b = 4; b >= 0; b--) { const r = even ? lngR : latR, mid = (r[0] + r[1]) / 2; if ((n >> b) & 1) r[0] = mid; else r[1] = mid; even = !even; } }
  return [(latR[0] + latR[1]) / 2, (lngR[0] + lngR[1]) / 2];
}
function dist(a, b) {
  const R = 6371e3, r = x => x * Math.PI / 180, dLat = r(b[0] - a[0]), dLng = r(b[1] - a[1]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
// every 4-letter geohash cell (about 39 x 20 km) that touches the circle around the user
function cellsNear([lat, lng], meters) {
  const dLat = meters / 111320, dLng = meters / (111320 * Math.cos(lat * Math.PI / 180)), set = new Set();
  for (let y = -dLat; y <= dLat + 1e-9; y += dLat / 6) for (let x = -dLng; x <= dLng + 1e-9; x += dLng / 6) set.add(geohash(lat + y, lng + x, 4));
  return [...set];
}

// ---------- page parts ----------
const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'chat.css?v=6'; document.head.appendChild(css);
const bar = document.createElement('aside'); bar.className = 'gchat'; bar.setAttribute('aria-label', 'Chat rooms');
const tab = document.createElement('button'); tab.className = 'gchat-tab'; tab.type = 'button'; tab.innerHTML = '<span>💬</span> Chat';
const ticker = document.createElement('div'); ticker.className = 'gticker'; ticker.setAttribute('aria-live', 'off');
document.body.append(bar, tab, ticker);
// the chat starts at the line under the shorts row (the bottom of the page header) and
// stays pinned to the top of the screen once that line scrolls away
const head = document.querySelector('header.top');
let placeQ = 0;
function placeBar() { placeQ = 0; const b = head ? head.getBoundingClientRect().bottom : 0; bar.style.top = Math.max(0, Math.round(b)) + 'px'; }
const queuePlace = () => { if (!placeQ) placeQ = requestAnimationFrame(placeBar); };
addEventListener('scroll', queuePlace, { passive: true }); addEventListener('resize', queuePlace);
if (head && 'ResizeObserver' in window) new ResizeObserver(queuePlace).observe(head);
placeBar();

const stateOpts = Object.entries(STATES).sort((a, b) => a[1].localeCompare(b[1])).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
bar.innerHTML = `
  <header class="gc-head">
    <b>Chat rooms</b><span class="gc-online"></span>
    <button type="button" class="gc-x" aria-label="Close chat">✕</button>
  </header>
  <div class="gc-rooms">
    <div class="gc-kinds" role="tablist">
      <button type="button" data-kind="guest" class="on">Guest</button>
      <button type="button" data-kind="local">Local</button>
      <button type="button" data-kind="state">US states</button>
      <button type="button" data-kind="country">Countries</button>
    </div>
    <div class="gc-cpick" hidden>
      <select class="gc-country" aria-label="Country"><option value="">Pick a country…</option>${Object.entries(COUNTRIES).sort((a, b) => a[1].localeCompare(b[1])).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select>
    </div>
    <div class="gc-pick" hidden>
      <select class="gc-state" aria-label="State"><option value="">Pick a state…</option>${stateOpts}</select>
      <select class="gc-city" aria-label="City" disabled><option value="">Whole state</option></select>
    </div>
    <div class="gc-radius" hidden>
      <span>Show people within</span>
      ${RADII.map(r => `<label><input type="checkbox" name="gcr" value="${r}"> ${r} mi</label>`).join('')}
    </div>
  </div>
  <div class="gc-title"></div>
  <ol class="gc-list" aria-live="polite"></ol>
  <div class="gc-gate" hidden></div>
  <form class="gc-send" autocomplete="off">
    <button type="button" class="gc-emo" title="Emojis" aria-label="Emojis" disabled><img src="emoji/globe.svg" alt="" width="22" height="22"></button>
    <input class="gc-in" maxlength="300" placeholder="Sign in to chat" disabled>
    <button type="submit" disabled>Send</button>
    <div class="gc-emopanel" hidden></div>
  </form>
  <footer class="gc-foot"><span class="gc-me"></span><a href="privacy.html#chat" target="_blank" rel="noopener">Chat rules &amp; privacy</a></footer>`;

const els = { list: $('.gc-list', bar), title: $('.gc-title', bar), gate: $('.gc-gate', bar), form: $('.gc-send', bar), input: $('.gc-in', bar),
  sendBtn: $('.gc-send button[type=submit]', bar), emo: $('.gc-emo', bar), emoPanel: $('.gc-emopanel', bar), me: $('.gc-me', bar), online: $('.gc-online', bar), pick: $('.gc-pick', bar), radius: $('.gc-radius', bar),
  st: $('.gc-state', bar), city: $('.gc-city', bar), cpick: $('.gc-cpick', bar), country: $('.gc-country', bar) };

// Global Scope animated emojis: type :name: or pick from the panel
const EMOJI = {"globe": "Global Scope", "lol": "LOL", "fire": "Fire", "heart": "Love", "hundred": "100", "clap": "Clap", "mindblown": "Mind blown", "siren": "Breaking news", "eyes": "Eyes", "shock": "Shocked", "cool": "Cool", "cry": "Crying", "party": "Party", "skull": "Dead", "rocket": "To the moon", "crown": "King", "money": "Money", "w": "W", "l": "L", "popcorn": "Popcorn", "chartup": "Going up", "thumbsup": "Thumbs up", "wave": "Hi", "micdrop": "Mic drop"};
const emo = html => html.replace(/:([a-z0-9]{1,12}):/g, (m, k) => EMOJI[k] ? `<img class="gc-emoji" src="emoji/${k}.svg" alt=":${k}:" title="${EMOJI[k]}" width="26" height="26" loading="lazy">` : m);
els.emoPanel.innerHTML = Object.entries(EMOJI).map(([k, t]) => `<button type="button" data-k="${k}" title="${t}"><img src="emoji/${k}.svg" alt="${t}" width="30" height="30" loading="lazy"></button>`).join('');
els.emo.onclick = e => { e.stopPropagation(); els.emoPanel.hidden = !els.emoPanel.hidden; };
els.emoPanel.onclick = e => {
  const b = e.target.closest('button[data-k]'); if (!b) return;
  const i = els.input, code = `:${b.dataset.k}: `, at = i.selectionStart ?? i.value.length;
  if (i.value.length + code.length > 300) return;
  i.value = i.value.slice(0, at) + code + i.value.slice(i.selectionEnd ?? at); i.focus(); i.selectionStart = i.selectionEnd = at + code.length;
};
document.addEventListener('click', e => { if (!els.emoPanel.hidden && !e.target.closest('.gc-emopanel,.gc-emo')) els.emoPanel.hidden = true; });

// open / close; docked on wide screens, sliding over the page on phones
function setOpen(open) {
  document.documentElement.classList.toggle('gchat-open', open); store.set('gs-chat-open', open);
  tab.hidden = open; if (open) els.input.focus({ preventScroll: true });
}
tab.onclick = () => setOpen(true);
$('.gc-x', bar).onclick = () => setOpen(false);
setOpen(store.get('gs-chat-open', innerWidth > 1200));

if (!FIREBASE.apiKey) {
  els.title.textContent = 'Chat is being set up';
  els.gate.hidden = false; els.gate.innerHTML = '<p>Chat rooms open very soon. Check back shortly!</p>';
  ticker.hidden = true;
  throw new Error('chat: no Firebase config yet');
}

// ---------- feedback (anyone can send; it shows on the moderator page) ----------
const fbBtn = document.createElement('button'); fbBtn.type = 'button'; fbBtn.className = 'gfb-btn'; fbBtn.textContent = '✍️ Feedback';
const fbBox = document.createElement('div'); fbBox.className = 'gfb'; fbBox.hidden = true;
fbBox.innerHTML = `<form class="gfb-card" autocomplete="off">
  <h3>Send feedback</h3>
  <p>Found a problem or have an idea? Tell us. It goes straight to the people who run Global Scope.</p>
  <label>What's it about?<select name="kind"><option>Bug / something broken</option><option>Idea / request</option><option>Videos</option><option>Chat</option><option>Other</option></select></label>
  <label>Your feedback<textarea name="text" rows="5" maxlength="2000" required minlength="3" placeholder="What happened, or what would you like to see?"></textarea></label>
  <label>Your email (optional, only if you want a reply)<input name="contact" type="email" maxlength="100" placeholder="you@example.com"></label>
  <div class="gfb-row"><button type="button" class="gfb-cancel">Cancel</button><button class="gfb-send">Send</button></div>
  <p class="gfb-msg" hidden></p></form>`;
document.body.append(fbBtn, fbBox);
fbBtn.onclick = () => { fbBox.hidden = false; $('textarea', fbBox).focus(); };
$('.gfb-cancel', fbBox).onclick = () => { fbBox.hidden = true; };
fbBox.addEventListener('click', e => { if (e.target === fbBox) fbBox.hidden = true; });
let fbSend = null;   // set once Firebase is ready
$('form', fbBox).onsubmit = async e => {
  e.preventDefault(); const f = e.target, msg = $('.gfb-msg', fbBox), btn = $('.gfb-send', fbBox);
  const text = f.text.value.trim(); if (text.length < 3) return;
  if (!fbSend) { msg.hidden = false; msg.textContent = 'Feedback isn’t available right now. Please try later.'; return; }
  btn.disabled = true; msg.hidden = false; msg.textContent = 'Sending…';
  try {
    await fbSend({ text, kind: f.kind.value, contact: f.contact.value.trim().slice(0, 100), page: (window.gsWhere?.() || location.hash || '').slice(0, 120),
      screen: `${innerWidth}x${innerHeight}`, agent: navigator.userAgent.slice(0, 200) });
    f.reset(); msg.textContent = 'Thanks! Your feedback was sent. 🙏'; setTimeout(() => { fbBox.hidden = true; msg.hidden = true; }, 2200);
  } catch (err) { console.warn(err); msg.textContent = 'Couldn’t send that. Please try again.'; }
  btn.disabled = false;
};

// ---------- Firebase ----------
const app = initializeApp(FIREBASE);
const auth = getAuth(app);
const db = getFirestore(app);
fbSend = data => addDoc(collection(db, 'feedback'), { ...data, uid: auth.currentUser?.uid || '', ts: serverTimestamp() });
let user = null, profile = null, room = store.get('gs-chat-room', 'guest'), radius = store.get('gs-chat-radius', 10);
let unsubs = [], pos = null, blocked = new Set(store.get('gs-chat-blocked', [])), isAdmin = false;
document.documentElement.classList.add('gticker-on');

// ---------- rooms ----------
function setKind(kind) {
  bar.querySelectorAll('.gc-kinds button').forEach(b => b.classList.toggle('on', b.dataset.kind === kind));
  els.pick.hidden = kind !== 'state'; els.radius.hidden = kind !== 'local'; els.cpick.hidden = kind !== 'country';
}
bar.querySelectorAll('.gc-kinds button').forEach(b => b.onclick = () => {
  const k = b.dataset.kind; setKind(k);
  if (k === 'guest') join('guest');
  else if (k === 'local') join('local');
  else if (k === 'country') { if (els.country.value) join('cn-' + els.country.value); else { stop(); els.title.textContent = 'Pick a country'; els.list.innerHTML = ''; els.gate.hidden = true; } }
  else if (els.st.value) join(els.city.value ? `ct-${els.st.value}-${els.city.value}` : `st-${els.st.value}`);
  else { stop(); els.title.textContent = 'Pick a state, then a city if you like'; els.list.innerHTML = ''; els.gate.hidden = true; }
});
function fillCities(st) {
  els.city.innerHTML = '<option value="">Whole state</option>' + (CITIES[st] || []).map(c => `<option value="${slug(c)}">${esc(c)}</option>`).join('');
  els.city.disabled = !st;
}
els.country.onchange = () => { if (els.country.value) join('cn-' + els.country.value); };
els.st.onchange = () => { fillCities(els.st.value); if (els.st.value) join(`st-${els.st.value}`); };
els.city.onchange = () => join(els.city.value ? `ct-${els.st.value}-${els.city.value}` : `st-${els.st.value}`);
bar.querySelectorAll('input[name=gcr]').forEach(cb => {
  cb.checked = +cb.value === radius;
  cb.onchange = () => {   // checkboxes that act as one choice: 10, 15, 20 or 25 miles
    bar.querySelectorAll('input[name=gcr]').forEach(o => { o.checked = o === cb; });
    radius = +cb.value; store.set('gs-chat-radius', radius); if (room === 'local') join('local');
  };
});

function stop() { unsubs.forEach(u => u()); unsubs = []; }

async function join(id) {
  stop(); room = id; store.set('gs-chat-room', id);
  els.list.innerHTML = ''; els.gate.hidden = true; els.title.textContent = roomName(id);
  if (id === 'local') return joinLocal();
  setComposer();
  const q = query(collection(db, 'rooms', id, 'messages'), orderBy('ts', 'desc'), limit(60));
  unsubs.push(onSnapshot(q, s => render(s.docs.map(d => ({ id: d.id, room: id, ...d.data() }))), e => showError(e)));
  heartbeat();
}

// Local: signed in, 18+, and location turned on, or no entry
async function joinLocal() {
  if (!user) return gate('<p><b>Local</b> shows people near you. Sign in to join.</p><button type="button" class="gc-btn" data-act="signin">Sign in with Google</button>');
  if (!profile) return;   // the nickname form is showing
  if (!profile.adult) return gate(`<p><b>Local is for adults only.</b> Because it connects you with people near you, you must be 18 or older.</p>
    <label class="gc-check"><input type="checkbox" class="gc-18"> I confirm I am 18 or older</label><button type="button" class="gc-btn" data-act="adult">Continue</button>`);
  if (!('geolocation' in navigator)) return gate('<p>Your browser can’t share your location, so Local isn’t available here.</p>');
  gate('<p>Checking your location…</p>');
  pos = await new Promise(res => navigator.geolocation.getCurrentPosition(p => res([p.coords.latitude, p.coords.longitude]), () => res(null),
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 }));
  if (room !== 'local') return;
  if (!pos) return gate(`<p><b>Location must be on to join Local.</b></p><p>Allow location for this site in your browser (the icon next to the address bar), then try again.</p>
    <button type="button" class="gc-btn" data-act="retry">Try again</button>`);
  els.gate.hidden = true;
  els.title.textContent = `Local · within ${radius} miles`;
  setComposer();
  const cells = cellsNear(pos, radius * MI), got = new Map();
  for (const c of cells) {
    const q = query(collection(db, 'rooms', 'lc-' + c, 'messages'), orderBy('ts', 'desc'), limit(40));
    unsubs.push(onSnapshot(q, s => {
      got.set(c, s.docs.map(d => ({ id: d.id, room: 'lc-' + c, ...d.data() })).filter(m => m.lat == null || dist(pos, [m.lat, m.lng]) <= radius * MI));
      render([...got.values()].flat());
    }, e => showError(e)));
  }
  heartbeat();
}

function gate(html) { els.gate.innerHTML = html; els.gate.hidden = false; setComposer(); }
els.gate.addEventListener('click', async e => {
  const act = e.target.closest('[data-act]')?.dataset.act; if (!act) return;
  if (act === 'signin') signIn();
  if (act === 'retry') join('local');
  if (act === 'adult') {
    if (!$('.gc-18', els.gate).checked) return;
    await setDoc(doc(db, 'users', user.uid), { adult: true }, { merge: true });
    profile.adult = true; join('local');
  }
});

// ---------- messages ----------
function render(msgs) {
  msgs = msgs.filter(m => !blocked.has(m.uid)).sort((a, b) => (a.ts?.toMillis?.() ?? Date.now()) - (b.ts?.toMillis?.() ?? Date.now())).slice(-80);
  const atBottom = els.list.scrollHeight - els.list.scrollTop - els.list.clientHeight < 60;
  els.list.innerHTML = msgs.length ? msgs.map(m => `
    <li data-id="${esc(m.id)}" data-room="${esc(m.room)}" data-uid="${esc(m.uid)}" class="${m.uid === user?.uid ? 'mine' : ''}">
      <span class="gc-who">${esc(m.nick)}<i>#${tag(m.uid)}</i></span><span class="gc-ago">${ago(m.ts)}</span>
      <p>${emo(esc(mask(m.text)))}</p>
      <span class="gc-acts">${m.uid !== user?.uid ? '<button type="button" data-a="report">Report</button><button type="button" data-a="block">Block</button>' : ''}${isAdmin ? '<button type="button" data-a="del">Delete</button><button type="button" data-a="ban">Ban</button>' : ''}</span>
    </li>`).join('') : `<li class="gc-empty">No messages yet. Say hi 👋</li>`;
  if (atBottom || msgs.some(m => m.uid === user?.uid && !m.ts)) els.list.scrollTop = els.list.scrollHeight;
}
els.list.addEventListener('click', async e => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const li = b.closest('li'), { id, room: r, uid } = li.dataset;
  if (b.dataset.a === 'block') { blocked.add(uid); store.set('gs-chat-blocked', [...blocked]); li.remove(); return; }
  if (!user) return signIn();
  if (b.dataset.a === 'report') {
    const why = prompt('Why are you reporting this message? (spam, harassment, unsafe for kids, other)'); if (why == null) return;
    await addDoc(collection(db, 'reports'), { room: r, msg: id, uid, reporter: user.uid, why: why.slice(0, 200), ts: serverTimestamp() });
    b.textContent = 'Reported'; b.disabled = true;
  }
  if (b.dataset.a === 'del' && isAdmin) await deleteDoc(doc(db, 'rooms', r, 'messages', id));
  if (b.dataset.a === 'ban' && isAdmin && confirm('Ban this person from chat?')) await setDoc(doc(db, 'banned', uid), { by: user.uid, ts: serverTimestamp() });
});

function setComposer() {
  const can = !!(user && profile && els.gate.hidden && !profile.banned);
  els.input.disabled = els.sendBtn.disabled = els.emo.disabled = !can; if (!can) els.emoPanel.hidden = true;
  els.input.placeholder = !user ? 'Sign in to chat' : profile?.banned ? 'You can’t chat right now' : can ? `Message ${roomName(room)}…` : '';
}
let lastSend = 0;
els.form.onsubmit = async e => {
  e.preventDefault();
  const text = els.input.value.trim().replace(/\s+/g, ' ');
  if (!text || !user || !profile) return;
  if (LINK_RE.test(text)) return flash('Links, @handles, emails and phone numbers aren’t allowed in chat. Keep it safe!');
  if (SLUR_RE.test(text)) return flash('That word isn’t allowed here.');
  if (Date.now() - lastSend < 3000) return flash('Slow down a little.');
  let target = room, extra = {};
  if (room === 'local') {
    if (!pos) return;
    const g5 = geohash(pos[0], pos[1], 5), [la, ln] = ghCenter(g5);   // only a ~5 km area is ever stored, never the exact spot
    target = 'lc-' + g5.slice(0, 4); extra = { lat: +la.toFixed(3), lng: +ln.toFixed(3) };
  }
  if (!/^(guest|cn-[A-Z]{2}|st-[A-Z]{2}|ct-[A-Z]{2}-[a-z0-9-]+|lc-[0-9b-hjkmnp-z]{4})$/.test(target)) return;
  els.input.value = ''; lastSend = Date.now();
  try {
    if (MONITOR) {   // the AI chat monitor checks every message before it's saved
      const r = await fetch(MONITOR + '/send', { method: 'POST', headers: { authorization: 'Bearer ' + await user.getIdToken(), 'content-type': 'application/json' },
        body: JSON.stringify({ room: target, text, ...extra }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { if (r.status !== 429 && r.status !== 500) els.input.value = ''; else els.input.value = text; if (j.banned) { profile.banned = true; setComposer(); } return flash(j.error || 'Message not sent.'); }
    } else {
      const b = writeBatch(db);
      b.set(doc(collection(db, 'rooms', target, 'messages')), { uid: user.uid, nick: profile.nick, text, ts: serverTimestamp(), ...extra });
      b.update(doc(db, 'users', user.uid), { last: serverTimestamp() });
      await b.commit();
    }
  } catch (err) { els.input.value = text; showError(err); }
};
function flash(msg) {
  let f = $('.gc-flash', bar); if (!f) { f = document.createElement('div'); f.className = 'gc-flash'; els.form.before(f); }
  f.textContent = msg; clearTimeout(f._t); f._t = setTimeout(() => f.remove(), 4000);
}
function showError(e) {
  console.warn('chat', e);
  flash(/permission/i.test(e?.message || '') ? 'You can’t do that here (or you’re sending too fast).' : 'Chat had a hiccup. Try again.');
}

// ---------- sign in & nickname ----------
async function signIn() {
  const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
  try { await signInWithPopup(auth, p); } catch (e) { if (/popup/i.test(e.code || '')) signInWithRedirect(auth, p); }
}
function nickForm() {
  gate(`<form class="gc-nick"><p><b>Pick a chat nickname.</b> Your real name and email are never shown.</p>
    <input name="n" maxlength="20" minlength="3" required pattern="[A-Za-z0-9_ ]{3,20}" placeholder="Nickname (3–20 letters or numbers)">
    <label class="gc-check"><input type="checkbox" name="a" required> I am 18 or older and I’ll follow the <a href="privacy.html#chat" target="_blank" rel="noopener">chat rules</a></label>
    <button class="gc-btn">Start chatting</button></form>`);
  $('.gc-nick', els.gate).onsubmit = async e => {
    e.preventDefault(); const f = e.target, nick = f.n.value.trim().replace(/\s+/g, ' ');
    if (SLUR_RE.test(nick) || BAD_RE.test(nick)) { BAD_RE.lastIndex = 0; return flash('Pick a different nickname.'); }
    BAD_RE.lastIndex = 0;
    await setDoc(doc(db, 'users', user.uid), { nick, age13: true, adult: true, created: serverTimestamp(), last: Timestamp.fromMillis(0) });
    profile = { nick, adult: true }; els.gate.hidden = true; showMe(); join(room);
  };
}
function showMe() {
  els.me.innerHTML = user ? `${profile ? `<b>${esc(profile.nick)}</b><i>#${tag(user.uid)}</i> · ` : ''}${isAdmin ? '<a href="mod.html" target="_blank" rel="noopener">Moderator page</a> · ' : ''}<button type="button" class="gc-link">Sign out</button>`
    : '<button type="button" class="gc-link">Sign in with Google</button>';
  $('.gc-link', els.me).onclick = () => user ? signOut(auth) : signIn();
}
onAuthStateChanged(auth, async u => {
  user = u; profile = null; isAdmin = false; showMe();
  if (u) {
    const [p, b, a] = await Promise.all([getDoc(doc(db, 'users', u.uid)), getDoc(doc(db, 'banned', u.uid)).catch(() => null), getDoc(doc(db, 'admins', u.uid)).catch(() => null)]);
    isAdmin = !!a?.exists();
    if (!p.exists()) { showMe(); return nickForm(); }
    profile = p.data(); profile.banned = !!b?.exists(); showMe();
  }
  const kind = room === 'guest' ? 'guest' : room === 'local' ? 'local' : room.startsWith('cn-') ? 'country' : 'state';
  setKind(kind); if (kind === 'country') els.country.value = room.slice(3);
  const m = room.match(/^(?:st|ct)-([A-Z]{2})(?:-(.+))?$/); if (m) { els.st.value = m[1]; fillCities(m[1]); els.city.value = m[2] || ''; }
  join(room);
});

// ---------- who's online (for the ticker and the head count) ----------
let beatT = 0;
function heartbeat() {
  clearTimeout(beatT);
  if (user && profile) setDoc(doc(db, 'presence', user.uid), { room: room.startsWith('lc-') ? 'local' : room, ts: serverTimestamp() }).catch(() => {});
  beatT = setTimeout(heartbeat, 60000);
}

// ---------- the ticker: the busiest room and what people are saying ----------
let tickRoom = null, tickUnsub = null;
async function refreshTicker() {
  let counts = {};
  try {
    const s = await getDocs(query(collection(db, 'presence'), where('ts', '>', Timestamp.fromMillis(Date.now() - 150000)), limit(1000)));
    s.forEach(d => { const r = d.data().room; counts[r] = (counts[r] || 0) + 1; });
  } catch {}
  const here = counts[room === 'local' ? 'local' : room] || 0;
  els.online.textContent = here ? `${here} here now` : '';
  const best = Object.entries(counts).filter(([r]) => r !== 'local').sort((a, b) => b[1] - a[1])[0];
  const r = best ? best[0] : 'guest', n = best ? best[1] : 0;
  if (r !== tickRoom) {
    tickRoom = r; tickUnsub?.();
    tickUnsub = onSnapshot(query(collection(db, 'rooms', r, 'messages'), orderBy('ts', 'desc'), limit(15)), s => {
      const msgs = s.docs.map(d => d.data()).filter(m => !blocked.has(m.uid)).reverse();
      ticker.innerHTML = `<button type="button" class="gt-room" title="Join this room"><span class="gt-live">● LIVE CHAT</span> ${esc(roomName(r))}${tickN ? ` · ${tickN} chatting` : ''}</button>
        <div class="gt-track"><div class="gt-run">${(msgs.length ? msgs : [{ nick: 'Global Scope', text: 'Chat rooms are open! Click Chat on the right to join.' }])
          .map(m => `<span class="gt-msg"><b>${esc(m.nick)}:</b> ${emo(esc(mask(m.text)))}</span>`).join('')}</div></div>`;
      const run = $('.gt-run', ticker); run.innerHTML += run.innerHTML;   // seamless loop
      run.style.animationDuration = Math.max(25, run.scrollWidth / 2 / 60) + 's';
      $('.gt-room', ticker).onclick = () => { setOpen(true); const m = r.match(/^(?:st|ct)-([A-Z]{2})(?:-(.+))?$/);
        setKind(r === 'guest' ? 'guest' : r.startsWith('cn-') ? 'country' : 'state'); if (r.startsWith('cn-')) els.country.value = r.slice(3); if (m) { els.st.value = m[1]; fillCities(m[1]); els.city.value = m[2] || ''; } join(r); };
    }, () => {});
  }
  tickN = n;
  const lbl = $('.gt-room', ticker); if (lbl) lbl.innerHTML = `<span class="gt-live">● LIVE CHAT</span> ${esc(roomName(r))}${n ? ` · ${n} chatting` : ''}`;
}
let tickN = 0;
refreshTicker(); setInterval(refreshTicker, 60000);
