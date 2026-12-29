/* Play on TV from the web: this screen runs the game, a phone (pad.html) is the controller.
   PeerJS introduces the two; after that they talk to each other directly. */
{
const isTv = location.hash === '#tv', PRE = 'tideofcannons-tv-', SAVE = 'tide3d.v1', base = location.href.split('#')[0].replace(/index\.html$/, '');
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
document.head.append(el(`<style>
.tvd{position:fixed;inset:0;z-index:50;display:grid;place-items:center;overflow:auto;padding:20px;background:rgba(14,9,9,.95);color:#fff6e4;font:700 18px/1.35 "Alegreya Sans",sans-serif;text-shadow:none;touch-action:pan-y}
.tvd>div{width:min(620px,100%)}.tvd h2{font:700 44px/1 "Grenze Gotisch",serif;margin:0 0 10px}.tvd p{margin:0 0 12px}
.tvd button{display:block;width:100%;min-height:56px;margin-top:10px;border-radius:8px;border:0;background:#3b2c22;color:#fff6e4;font:800 19px "Alegreya Sans",sans-serif}.tvd button.p{background:#e9b44c;color:#15100c}
.tvd.big>div{width:auto;display:flex;gap:5vh;align-items:center;font-size:max(17px,3.1vh)}.tvd.big h2{font-size:max(34px,8vh)}.tvd .code{font:800 max(52px,14vh)/1 "Alegreya Sans",sans-serif;letter-spacing:.06em;color:#e9b44c;margin:.1em 0}
.tvd .qr{flex:none;width:min(44vh,40vw);background:#fff;padding:1.6vh;border-radius:10px}.tvd .qr svg{display:block;width:100%;height:auto}
</style>`));

if (!isTv) { /* the button in the menu */
  const b = document.getElementById('mTv');
  if (b && !window.Bridge) {
    b.hidden = false;
    b.onclick = () => {
      const d = el(`<div class="tvd" role="dialog" aria-label="Play on TV"><div><h2>Play on TV</h2>
<p>The game runs on the TV and your phone becomes the controller. Both need internet.</p>
<p>1. On the TV, open its web browser and go to this same address, then press Play on TV and choose the first button.<br>2. On your phone, scan the picture on the TV, or choose the second button and type the code.</p>
<button class="p" data-a="tv">This screen is the TV</button><button class="p" data-a="pad">This phone is the controller</button><button data-a="x">Close</button>
<p style="margin-top:14px;font-size:16px;opacity:.85">No web browser on your TV? You can copy the phone's screen to it instead: Smart View on Samsung, Cast on other Android phones, Screen Mirroring on iPhone.</p></div></div>`);
      d.onclick = (e) => { const a = e.target.dataset.a; if (a === 'x' || e.target === d) d.remove(); if (a === 'tv') { location.hash = 'tv'; location.reload(); } if (a === 'pad') location.href = 'pad.html'; };
      d.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') d.remove(); });
      document.body.append(d); d.querySelector('button').focus();
    };
  }
}

if (isTv && window.Bridge && window.Bridge.web) {
  let peer, conn = null, code, heard = 0, lastSave = localStorage.getItem(SAVE) || '';
  const G = window.TOC, OK = new Set(['up', 'down', 'left', 'right', 'ok', 'back', 'pause', 'fire', 'fire0', 'spec', 'anc', 'anc0', 'aa', 'aa0', 'ally', 'view', 'lock', 'wep', 'look', 'stick']);
  const d = el(`<div class="tvd big" role="dialog" aria-label="Connect your phone"><div><div class="qr"></div><div><h2>Connect your phone</h2><p id="tvS">Getting a code…</p><div class="code" id="tvC"></div><p>Scan the picture with the phone's camera. Or open the game on the phone, press Play on TV and type the code.</p><p>Press OK on the TV remote once to turn on the sound.</p></div></div></div>`);
  document.body.append(d);
  const txt = (s) => { d.querySelector('#tvS').textContent = s; }, num = (v, m) => Math.max(-m, Math.min(m, +v || 0));
  const letGo = () => { G.remote('stick', 0, 0); for (const c of ['fire0', 'anc0', 'aa0']) G.remote(c); };
  const lost = () => { if (!conn) return; const c = conn; conn = null; try { c.close(); } catch {} G.S && delete G.inp.k[' ']; letGo(); if (G.g.mode === 'play' && !G.k.paused) G.remote('pause'); txt('The phone is disconnected. Connect again:'); d.hidden = false; d.style.display = ''; };
  /* the save with more ships and stars wins, then both keep the same one */
  const worth = (j) => { try { const s = JSON.parse(j); return (s.own || 0) * 1e6 + Object.values(s.stars || {}).reduce((a, b) => a + b, 0) * 1e4 + (s.gold || 0); } catch { return -1; } };
  const start = () => {
    code = sessionStorage.getItem('toc-tv') || String(10000 + Math.floor(Math.random() * 90000));
    peer = new Peer(PRE + code, window.TOCPEER || {});
    peer.on('open', () => {
      try { sessionStorage.setItem('toc-tv', code); } catch {}
      d.querySelector('#tvC').textContent = code; txt('Your code:');
      const q = qrcode(0, 'M'); q.addData(base + 'pad.html#' + code); q.make(); d.querySelector('.qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    });
    peer.on('error', (e) => { if (e.type === 'unavailable-id') { try { sessionStorage.removeItem('toc-tv'); } catch {} peer.destroy(); setTimeout(start, 400); } else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { if (!conn) txt('No internet connection. Trying again…'); setTimeout(() => { if (peer.disconnected && !peer.destroyed) peer.reconnect(); }, 3000); } else if (e.type === 'browser-incompatible') txt("This TV's browser can't connect to a phone. Copy the phone's screen to the TV instead."); });
    peer.on('disconnected', () => setTimeout(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 2500));
    peer.on('connection', (c) => {
      c.on('open', () => {
        if (conn && conn.open && Date.now() - heard < 4000) { c.send({ full: 1 }); setTimeout(() => c.close(), 500); return; }
        conn = c; heard = Date.now(); d.style.display = 'none'; c.send({ hi: 1 });
      });
      c.on('data', (m) => {
        if (c !== conn || !m || typeof m !== 'object') return; heard = Date.now();
        if (typeof m.save === 'string' && m.save.length < 20000) {
          const mine = localStorage.getItem(SAVE) || '';
          if (m.save !== mine && worth(m.save) > worth(mine)) { try { Object.assign(G.S, JSON.parse(m.save)); localStorage.setItem(SAVE, m.save); } catch {} c.send({ wait: 1 }); setTimeout(() => { localStorage.setItem(SAVE, m.save); location.reload(); }, 300); } else if (mine) c.send({ save: mine });
        }
        if (OK.has(m.c)) G.remote(m.c, num(m.a, m.c === 'look' ? 400 : 1), num(m.b, m.c === 'look' ? 400 : 1));
      });
      c.on('close', () => { if (c === conn) lost(); });
    });
  };
  window.Bridge.send = (o) => { if (conn && conn.open) conn.send(o); };
  setInterval(() => {
    if (!conn) return; if (Date.now() - heard > 5000) { lost(); return; }
    const s = localStorage.getItem(SAVE) || ''; if (s !== lastSave) { lastSave = s; conn.send({ save: s }); }
  }, 1000);
  const wake = () => { G.remote('stick', 0, 0); try { document.fullscreenElement || document.documentElement.requestFullscreen().catch(() => {}); } catch {} };
  addEventListener('keydown', wake, { once: true }); addEventListener('pointerdown', wake, { once: true });
  addEventListener('pagehide', () => peer && peer.destroy());
  start();
}
}
