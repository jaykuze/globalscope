// Global Scope quick tour: a pointer glides over the page and shows how everything works, one short step at a time.
// It only points and scrolls (it never clicks anything for you). Start it with the "? Tour" button; new visitors
// are offered it once.
(() => {
  const phone = () => innerWidth <= 700 || matchMedia('(hover:none)').matches;
  const tap = () => phone() ? 'Tap' : 'Click';
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
  const STEPS = [
    { sel: '#hero', text: () => `<b>The 3 most-watched videos right now</b> play here, muted. ${phone() ? 'Swipe sideways to see all three.' : ''}` },
    { sel: '#pMute', text: () => `${tap()} <b>Unmute video</b> for sound. <b>Prev / Next</b> change the videos.` },
    { sel: '#psq', text: () => `<b>Search</b> a person, place or event. The 3 big videos switch to the top results.` },
    { sel: '.tabbar .tabs', text: () => `<b>Global</b> is the whole world. <b>National</b> is one country. <b>Local</b> is your city or state.` },
    { sel: '#lang', text: () => `<b>Translate</b> the whole site into your language.` },
    { sel: '#pickBtn', text: () => `<b>Choose outlets</b>: turn news outlets on or off.` },
    { sel: '#soundBtn', text: () => `This button turns the <b>background music</b> on or off. ${tap()} it any time to mute the music. Your choice is remembered.` },
    { sel: '#topics', text: () => `Pick a subject: <b>Live TV, Finance, Sports, Music</b> and more. ${phone() ? 'Swipe for more.' : ''}` },
    { sel: '#topstories', text: () => `<b>Top stories</b>: one top video from each place, best first.` },
    { sel: '#rows section.row', text: () => `Each row is a country or outlet, ranked by today's views. ${phone() ? 'Swipe a row sideways' : 'Use the ‹ › arrows'} for more videos.` },
    { sel: '#rows .card[data-id]', text: () => `${tap()} any video to play it in the <b>pop-out player</b>. Prev / Next move through the row.` },
    { sel: '.gchat-tab, html.gchat-open .gchat', text: () => `<b>Chat</b>: talk in Guest, Local, state and country rooms, and <b>go live</b> on camera. ${phone() ? 'Swipe the chat right to hide it, and in from the right edge to bring it back.' : 'Close it any time with ✕.'}` },
    { sel: '.gticker', text: () => `New chat messages scroll by down here.` },
    { sel: '.gfb-btn', text: () => `Tell us what to fix or add with <b>Feedback</b>. That's it, enjoy!` },
  ];

  STEPS.forEach((s, n) => { s.v = n; });   // each step's recorded narration: voice/tour-<n>-<d|p>.mp3
  const css = document.createElement('style');
  css.textContent = `
.gtour-btn{position:fixed;right:12px;top:12px;z-index:28;padding:7px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,15,34,.85);color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.4)}
.gtour-btn b{display:inline-grid;place-items:center;width:18px;height:18px;margin-right:5px;border-radius:50%;background:#e0245e;font-size:12px}
.gtour-on .gtour-btn{display:none}
.gtour-btn{transition:opacity .5s,transform .5s}.gtour-btn.gone{opacity:0;transform:scale(.85)}
@media (max-width:700px){.gtour-btn{top:8px;right:8px;width:34px;height:34px;padding:0;font-size:0;border-radius:50%}.gtour-btn b{margin:0;width:22px;height:22px;font-size:14px}}
.gtour-shade{position:fixed;z-index:70;pointer-events:none;border-radius:12px;box-shadow:0 0 0 9999px rgba(0,0,0,.55),0 0 0 3px #e0245e;transition:all .55s cubic-bezier(.4,.1,.2,1)}
.gtour-hand{position:fixed;z-index:72;left:0;top:0;width:34px;height:34px;pointer-events:none;transition:transform .9s cubic-bezier(.5,.05,.2,1);filter:drop-shadow(0 3px 6px rgba(0,0,0,.6))}
.gtour-hand.tap::after{content:'';position:absolute;left:2px;top:0;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;border:3px solid #fff;animation:gtourTap .7s ease-out}
@keyframes gtourTap{from{transform:scale(.3);opacity:1}to{transform:scale(1.6);opacity:0}}
.gtour-tip{position:fixed;z-index:73;width:min(320px,calc(100vw - 24px));padding:14px 14px 10px;border-radius:14px;background:#0b1128;color:#e9eef8;border:1px solid rgba(255,255,255,.18);box-shadow:0 14px 40px rgba(0,0,0,.6);font:15px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;transition:top .5s ease,left .5s ease,opacity .25s}
.gtour-tip p{margin:0 0 10px}.gtour-tip b{color:#fff}
.gtour-row{display:flex;align-items:center;gap:6px}
.gtour-n{flex:1;color:#8890a6;font-size:12px}
.gtour-row button{padding:7px 12px;border-radius:9px;border:0;font:600 13px system-ui,sans-serif;cursor:pointer;background:#253055;color:#fff}
.gtour-row .gtour-next{background:#e0245e}
.gtour-row .gtour-voice{padding:7px 9px;background:transparent;border:1px solid rgba(255,255,255,.2)}
.gtour-bar{height:3px;margin:8px -14px -10px;border-radius:0 0 14px 14px;background:rgba(255,255,255,.08);overflow:hidden}
.gtour-bar i{display:block;height:100%;width:0;background:#e0245e}
.gtour-offer{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:69;display:flex;align-items:center;gap:10px;padding:10px 12px 10px 16px;border-radius:999px;background:#0b1128;color:#fff;border:1px solid rgba(255,255,255,.2);box-shadow:0 10px 30px rgba(0,0,0,.6);font:600 14px system-ui,sans-serif;white-space:nowrap}
.gtour-offer button{border:0;border-radius:999px;padding:7px 12px;font:600 13px system-ui,sans-serif;cursor:pointer}
@media (prefers-reduced-motion:reduce){.gtour-shade,.gtour-hand,.gtour-tip{transition:none}}`;
  document.head.append(css);

  const hand = document.createElement('div'); hand.className = 'gtour-hand'; hand.hidden = true;
  hand.innerHTML = '<svg viewBox="0 0 24 24" width="34" height="34"><path d="M5 2l14 11-6.2.9 3.6 7.2-2.7 1.3-3.6-7.2L5 19z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  const shade = document.createElement('div'); shade.className = 'gtour-shade'; shade.hidden = true;
  const tip = document.createElement('div'); tip.className = 'gtour-tip'; tip.hidden = true; tip.setAttribute('role', 'dialog'); tip.setAttribute('aria-live', 'polite');
  tip.innerHTML = '<p></p><div class="gtour-row"><span class="gtour-n"></span><button type="button" class="gtour-voice" aria-label="Turn the narration off">🔊</button><button type="button" class="gtour-skip">Skip</button><button type="button" class="gtour-back">Back</button><button type="button" class="gtour-next">Next</button></div><div class="gtour-bar"><i></i></div>';
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'gtour-btn'; btn.innerHTML = '<b>?</b>Tour'; btn.setAttribute('aria-label', 'Take a quick tour of Global Scope');
  document.body.append(shade, hand, tip, btn);

  let steps = [], i = 0, timer = 0, raf = 0, hx = innerWidth / 2, hy = innerHeight - 60;
  const DWELL = 7000;   // how long each step stays when the narration is off (a little slower than before)
  // narration: a soft, natural woman's voice reading each step (recorded files, so it sounds the same on every device)
  const voice = new Audio(); voice.preload = 'auto';
  let voiceOn = store.get('gs-tour-voice') !== '0';
  const vfile = s => `voice/tour-${s.v}-${phone() ? 'p' : 'd'}.mp3?v=1`;
  const music = () => {};   // (videos and music are silenced for the whole tour: see hush)
  const hush = on => { try { window.GS_TOUR_HUSH?.(on); } catch {} };   // every video and the background music quiet while the tour plays
  const setVoiceBtn = () => { const b = tip.querySelector('.gtour-voice'); b.textContent = voiceOn ? '🔊' : '🔇'; b.setAttribute('aria-label', voiceOn ? 'Turn the narration off' : 'Turn the narration on'); };
  const visible = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(el).visibility !== 'hidden'; };
  const find = s => [...document.querySelectorAll(s.sel)].find(visible);

  function place() {
    const s = steps[i], el = s && find(s); if (!el) return;
    const r = el.getBoundingClientRect(), pad = 6;
    const box = { l: Math.max(4, r.left - pad), t: Math.max(4, r.top - pad), w: Math.min(innerWidth - 8, r.width + pad * 2), h: Math.min(innerHeight - 8, r.height + pad * 2) };
    Object.assign(shade.style, { left: box.l + 'px', top: box.t + 'px', width: box.w + 'px', height: box.h + 'px' });
    // the pointer goes to the middle of the part (or its left side for wide ones)
    hx = Math.min(innerWidth - 30, box.l + Math.min(box.w / 2, 140)); hy = Math.min(innerHeight - 30, box.t + Math.min(box.h / 2, 90));
    hand.style.transform = `translate(${hx}px,${hy}px)`;
    // the tip goes below the part if there's room, otherwise above, otherwise at the bottom of the screen
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let top = box.t + box.h + 14; if (top + th > innerHeight - 8) top = box.t - th - 14; if (top < 8) top = innerHeight - th - 12;
    const left = Math.max(12, Math.min(innerWidth - tw - 12, box.l + box.w / 2 - tw / 2));
    tip.style.top = top + 'px'; tip.style.left = left + 'px';
  }
  const follow = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(place); };

  function go(n) {
    clearTimeout(timer);
    if (n < 0) n = 0;
    if (n >= steps.length) return end(true);
    i = n; const s = steps[i], el = find(s);
    if (!el) return go(i + 1);
    tip.querySelector('p').innerHTML = s.text();
    tip.querySelector('.gtour-n').textContent = `${i + 1} of ${steps.length}`;
    tip.querySelector('.gtour-back').hidden = i === 0;
    tip.querySelector('.gtour-next').textContent = i === steps.length - 1 ? 'Done' : 'Next';
    const fixed = getComputedStyle(el).position === 'fixed' || el.closest('.gchat-tab,.gchat,.gticker,.gfb-btn');
    if (!fixed) { const r = el.getBoundingClientRect(); if (r.top < 70 || r.bottom > innerHeight - 160) scrollTo({ top: scrollY + r.top - Math.max(80, innerHeight * 0.22), behavior: 'smooth' }); }
    setTimeout(() => { place(); hand.classList.remove('tap'); setTimeout(() => { hand.classList.add('tap'); }, 900); }, fixed ? 0 : 450);
    const bar = tip.querySelector('.gtour-bar i'); bar.style.transition = 'none'; bar.style.width = '0';
    const runBar = ms => requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transition = `width ${ms}ms linear`; bar.style.width = '100%'; }));
    const silent = () => { runBar(DWELL); timer = setTimeout(() => go(i + 1), DWELL + 450); };
    voice.pause(); voice.onended = null;
    if (!voiceOn) return silent();
    // she reads the step; the tour moves on a moment after she finishes
    const me = i; voice.src = vfile(s);
    voice.onloadedmetadata = () => { if (me === i) runBar(Math.max(4000, (voice.duration || 6) * 1000 + 1500)); };
    voice.onended = () => { if (me === i) timer = setTimeout(() => go(i + 1), 1500); };
    voice.onerror = () => { if (me === i) silent(); };
    music(true);
    voice.play().catch(() => { if (me === i) silent(); });   // (a browser that won't play sound yet: the tour just runs silently)
    const nx = steps[i + 1]; if (nx) { const pre = new Audio(); pre.preload = 'auto'; pre.src = vfile(nx); }
  }
  function start() {
    store.set('gs-tour-seen', '1'); offer?.remove();
    if (document.documentElement.classList.contains('gchat-open') && phone()) document.querySelector('.gc-x')?.click();   // (the chat covers the page on a phone)
    steps = STEPS.filter(s => find(s));
    if (!steps.length) return;
    document.documentElement.classList.add('gtour-on');
    hush(true);
    shade.hidden = hand.hidden = tip.hidden = false; setVoiceBtn();
    hand.style.transition = 'none'; hand.style.transform = `translate(${innerWidth / 2}px,${innerHeight - 60}px)`;
    requestAnimationFrame(() => { hand.style.transition = ''; go(0); });
    addEventListener('scroll', follow, { passive: true }); addEventListener('resize', follow);
  }
  function end() {
    clearTimeout(timer); voice.pause(); voice.onended = null; hush(false);
    document.documentElement.classList.remove('gtour-on');
    shade.hidden = hand.hidden = tip.hidden = true;
    removeEventListener('scroll', follow); removeEventListener('resize', follow);
    scrollTo({ top: 0, behavior: 'smooth' });   // back to the top of the page, to start fresh
    showBtn();   // the button shows again for 10 seconds, then fades
  }
  // the button fades away 10 seconds after the page opens (and after a tour), and comes back when the mouse goes
  // over it (on a phone, the first tap on it brings it back, the next one starts the tour)
  let hideT = 0;
  const hideLater = () => { clearTimeout(hideT); hideT = setTimeout(() => btn.classList.add('gone'), 10000); };
  const showBtn = () => { btn.classList.remove('gone'); hideLater(); };
  let tapWhileGone = false;
  btn.addEventListener('pointerdown', e => { tapWhileGone = e.pointerType !== 'mouse' && btn.classList.contains('gone'); });
  btn.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { btn.classList.remove('gone'); clearTimeout(hideT); } });
  btn.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hideLater(); });
  btn.addEventListener('focus', () => { if (!btn.matches(':focus-visible')) return; btn.classList.remove('gone'); clearTimeout(hideT); });
  btn.addEventListener('blur', hideLater);
  hideLater();
  btn.onclick = e => { if (tapWhileGone || btn.classList.contains('gone')) { tapWhileGone = false; e.preventDefault(); showBtn(); return; } start(); };
  tip.querySelector('.gtour-next').onclick = () => go(i + 1);
  tip.querySelector('.gtour-back').onclick = () => go(i - 1);
  tip.querySelector('.gtour-skip').onclick = end;
  tip.querySelector('.gtour-voice').onclick = () => { voiceOn = !voiceOn; store.set('gs-tour-voice', voiceOn ? '1' : '0'); setVoiceBtn(); if (!voiceOn) music(false); go(i); };
  addEventListener('keydown', e => { if (tip.hidden) return; if (e.key === 'Escape') end(); else if (e.key === 'ArrowRight') go(i + 1); else if (e.key === 'ArrowLeft') go(i - 1); });
  window.GS_TOUR = start;

  // new here? offer the tour once, a few seconds after the page has filled in
  let offer = null;
  // (one pop-up at a time: it waits while the "Tap anywhere for sound" button or the swipe feed is showing)
  const busyUp = () => { const t = document.getElementById('tapSound'); return (t && !t.hidden && getComputedStyle(t).display !== 'none') || document.querySelector('.feed:not([hidden])'); };
  if (!store.get('gs-tour-seen') && !/[?&]notour\b/.test(location.search)) setTimeout(function offerTour() {
    if (store.get('gs-tour-seen') || !document.querySelector('#rows .card')) return;
    if (busyUp()) return setTimeout(offerTour, 3000);
    offer = document.createElement('div'); offer.className = 'gtour-offer';
    offer.innerHTML = 'New here? <button type="button" style="background:#e0245e;color:#fff">Take the 1-minute tour</button><button type="button" aria-label="No thanks" style="background:#253055;color:#fff">✕</button>';
    offer.children[0].onclick = start;
    offer.children[1].onclick = () => { store.set('gs-tour-seen', '1'); offer.remove(); };
    document.body.append(offer);
  }, 6000);
  if (/[?&]tour\b/.test(location.search)) setTimeout(start, 3500);   // a link with ?tour starts it straight away
})();
