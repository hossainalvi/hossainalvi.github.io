/* Voice mode for "Ask my project". Loaded only when the microphone button is clicked.
   It listens, sends the sound to the small Cloudflare server to be written down, gets the answer the same way as a typed
   question, then speaks it. Nothing is recorded or kept, and the microphone is switched off when voice mode closes. */
import { PROJECTS } from '../content.js?v=1';
import { loadData, run } from './engine.js?v=2';
import { speech, LINES } from './speak.js?v=1';

const RATE = 16000, QUIET_END = 850, MAX_TALK = 15000, IDLE_HINT = 12000, IDLE_OFF = 45000;
const ICON = {
  mic: '<path d="M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3z"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>',
  off: '<path d="M15 9.5v-3a3 3 0 0 0-5.8-1M9 9.5v2a3 3 0 0 0 4.6 2.5M5.5 11.5a6.5 6.5 0 0 0 10 5.5M18.5 11.5c0 1-.2 1.9-.6 2.8M12 18v3M4 4l16 16"/>',
  end: '<path d="M6 6l12 12M18 6L6 18"/>',
  keys: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M7 10h.01M10.3 10h.01M13.7 10h.01M17 10h.01M8 14h8"/>'
};
export const svg = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
const TROUBLE = {
  blocked: ['The microphone is blocked', 'Allow the microphone for this site in your browser settings, then try again.'],
  nomic: ['No microphone found', 'Connect a microphone and try again, or type your question.'],
  browser: ['Voice doesn’t work in this browser', 'Try the latest Chrome, Edge, Safari or Firefox, or type your question.'],
  offline: ['The connection dropped', 'Check your internet and try again, or type your question.'],
  busy: ['The AI is busy right now', 'Please try again in a minute, or type your question.'],
  used: ['Voice is finished for today', 'The free daily voice allowance is used up. You can still type your question.'],
  idle: ['Are you still there?', 'I switched the microphone off. Carry on whenever you’re ready.']
};
const LABEL = { starting: 'Getting ready', listening: 'Listening', hearing: 'Listening', thinking: 'Thinking', speaking: 'Speaking', muted: 'Microphone off' };

export function startVoice({ box, def, bot, server, askServer, onEnd }) {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const btn = (c, icon, text, fn) => { const b = el('button', c); b.type = 'button'; b.innerHTML = svg(icon); b.append(el('span', '', text)); b.addEventListener('click', fn); return b; };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- the screen ---------- */
  const view = el('div', 'ask-voice'), orb = el('button', 'ask-orb'), art = el('canvas'), face = el('span', 'ask-face'), status = el('p', 'ask-state'), help = el('p', 'ask-help'), retry = el('div', 'ask-retry'), bar = el('div', 'ask-controls');
  orb.type = 'button'; face.innerHTML = bot; orb.append(art, face); status.setAttribute('role', 'status');
  const mute = btn('ask-round', 'mic', 'Mute', toggleMute), end = btn('ask-round ask-round--end', 'end', 'End', () => stop(true));
  mute.setAttribute('aria-pressed', 'false'); bar.append(mute, end); view.append(orb, status, help, retry, bar);
  box.classList.add('is-voice'); box.append(view); end.focus({ preventScroll: true });
  const mouth = [...face.querySelectorAll('path')].pop();
  orb.addEventListener('click', () => { if (state === 'speaking') { hush(); listen(); } else if (state === 'muted') toggleMute(); });

  let state = '', alive = true, turn = 0, ctx, stream, node, micMeter, outMeter, playing, muted = false, before = '', lastSaid = '', misses = 0, stopper = new AbortController();
  function set(s) { state = s; view.dataset.state = s; if (status.textContent !== (LABEL[s] || '')) status.textContent = LABEL[s] || ''; orb.setAttribute('aria-label', s === 'speaking' ? 'Interrupt and ask something else' : s === 'muted' ? 'Turn the microphone on' : LABEL[s] || 'Voice'); orb.disabled = !['speaking', 'muted'].includes(s); help.textContent = s === 'speaking' ? 'Speak or tap to interrupt' : ''; }

  /* ---------- microphone ---------- */
  async function open() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || !window.AudioWorkletNode || !navigator.mediaDevices?.getUserMedia) return trouble('browser');
    set('starting');
    try {
      ctx = new AC(); ctx.resume();
      const got = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      if (!alive) return got.getTracks().forEach(t => t.stop());
      stream = got; await ctx.resume();
      const code = URL.createObjectURL(new Blob(['registerProcessor("tap",class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(1024);this.n=0}process(i){const c=i[0][0];if(c)for(const v of c){this.b[this.n++]=v;if(this.n===1024){this.port.postMessage(this.b.slice());this.n=0}}return true}})'], { type: 'text/javascript' }));
      await ctx.audioWorklet.addModule(code); URL.revokeObjectURL(code); if (!alive) return;
      const src = ctx.createMediaStreamSource(stream); micMeter = ctx.createAnalyser(); micMeter.fftSize = 256; micMeter.smoothingTimeConstant = 0.75;
      outMeter = ctx.createAnalyser(); outMeter.fftSize = 256; outMeter.smoothingTimeConstant = 0.7; outMeter.connect(ctx.destination);
      node = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 1 }); node.port.onmessage = e => hear(e.data);
      const silent = ctx.createGain(); silent.gain.value = 0; src.connect(micMeter); src.connect(node); node.connect(silent).connect(ctx.destination);
      stream.getAudioTracks()[0].addEventListener('ended', () => alive && !closed && trouble('nomic'));
    } catch (e) {
      if (!alive) return; return trouble(e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'blocked' : ['NotFoundError', 'NotReadableError', 'OverconstrainedError'].includes(e?.name) ? 'nomic' : 'browser');
    }
    closed = false; say(LINES.hello(def));
  }
  let closed = true;
  function micOff() { closed = true; stream?.getTracks().forEach(t => t.stop()); stream = null; if (node) node.port.onmessage = null; node = null; micMeter = null; ctx?.close().catch(() => {}); ctx = null; }

  /* ---------- knowing when someone starts and stops talking ---------- */
  let room = [], pre = [], clip = [], talking = false, voiced = 0, quiet = 0, noise = 0.006, idle = 0, long = 0;
  const reset = () => { pre = []; clip = []; talking = false; voiced = quiet = idle = long = 0; };
  function hear(f) {
    if (!alive || muted || !ctx) return;
    const ms = f.length / ctx.sampleRate * 1000; let e = 0; for (const v of f) e += v * v; e = Math.sqrt(e / f.length);
    if (state !== 'listening' && state !== 'hearing' && state !== 'speaking') return;
    const over = state === 'speaking';
    /* The quietest moments of the last three seconds are the room itself: a fan, traffic, other people */
    if (!over) { room.push(e); if (room.length * ms > 3000) room.shift(); if (room.length % 4 === 0 || room.length * ms > 2900) noise = Math.min(0.02, Math.max(0.002, [...room].sort((a, b) => a - b)[Math.floor(room.length * 0.1)])); }
    /* While the AI talks, only a clearly louder voice counts, so it doesn't interrupt itself through the speakers */
    const bar = over ? Math.max(0.035, noise * 5, level(outMeter) * 0.22) : Math.max(0.011, noise * 2.6);
    if (!talking) {
      pre.push(f); if (pre.length * ms > 450) pre.shift();
      voiced = e > bar ? voiced + ms : Math.max(0, voiced - ms * 0.7);
      if (voiced > (over ? 260 : 120)) { talking = true; clip = pre; pre = []; quiet = 0; long = 0; if (over) hush(); turn++; set('hearing'); }
      else if (!over) { idle += ms; if (idle > IDLE_OFF) return trouble('idle'); if (idle > IDLE_HINT && !help.textContent) help.textContent = 'Ask about the problem, the numbers or the solution'; }
      return;
    }
    clip.push(f); long += ms; quiet = e < Math.max(0.009, noise * 1.9) ? quiet + ms : 0; if (e >= bar) voiced += ms;
    if (quiet > QUIET_END || long > MAX_TALK) { const c = clip, spoke = voiced; reset(); if (spoke < 220) return set('listening'); heard(wav(c, ctx.sampleRate)); }
  }
  /* 16 kHz mono, the format speech recognition expects */
  function wav(parts, from) {
    const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; }
    const step = from / RATE, n = Math.floor(all.length / step), d = new DataView(new ArrayBuffer(44 + n * 2)), txt = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
    txt(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); txt(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, RATE, true); d.setUint32(28, RATE * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); txt(36, 'data'); d.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { let s = 0, k = 0; for (let j = Math.floor(i * step); j < (i + 1) * step && j < all.length; j++) { s += all[j]; k++; } d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s / (k || 1))) * 32767, true); }
    return new Blob([d], { type: 'audio/wav' });
  }

  /* ---------- one turn of the conversation ---------- */
  function listen() { if (!alive || closed) return; reset(); set(muted ? 'muted' : 'listening'); }
  async function call(path, body, type) {
    const r = await fetch(server + path, { method: 'POST', headers: { 'content-type': type }, body, signal: AbortSignal.any ? AbortSignal.any([stopper.signal, AbortSignal.timeout(20000)]) : stopper.signal });
    if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || r.status); } return r;
  }
  async function heard(sound) {
    const mine = ++turn; set('thinking');
    try {
      const { text } = await (await call('/listen?project=' + def.id, sound, 'audio/wav')).json(); if (mine !== turn) return;
      if (!text) { if (++misses > 2) { misses = 0; return listen(); } return say(LINES.again()); }
      misses = 0; const q = text.trim(), plain = q.toLowerCase().replace(/[^\w\s']/g, '').replace(/\s+/g, ' ').trim();
      if (/^(ok |okay )?(thanks|thank you)( very much| so much| a lot)?$/.test(plain)) return say(LINES.thanks());
      if (/^(ok |okay )?(good ?bye|bye|bye bye|end voice mode|stop listening)$/.test(plain)) return say(LINES.bye(), () => stop(true));
      if (/^(stop|wait|never ?mind|hold on|pause)$/.test(plain)) return listen();
      if (/^(hi|hello|hey)( there)?$/.test(plain)) return say(LINES.hello(def));
      if (/^(can you |could you |please )?(repeat|say) (that|it)( again)?( please)?$/.test(plain) && lastSaid) return say(lastSaid);
      /* The ready questions use the same ready plans as the typed card */
      const h = def.hints.find(x => x.q.toLowerCase().replace(/[^\w\s']/g, '') === plain);
      const r = h?.section ? { kind: 'project', section: h.section } : h ? { kind: 'data', plan: h.plan } : await askServer(q, stopper.signal, before); if (mine !== turn) return;
      const o = r.kind === 'data' ? run(def, r.plan.calc ? {} : await loadData(def, import.meta.url), r.plan) : null; if (mine !== turn) return;
      if (r.kind !== 'unrelated') before = q.slice(0, 200);
      const line = speech(def, r, o, PROJECTS); view.dispatchEvent(new CustomEvent('ask-turn', { detail: { q, line } })); await say(line);
    } catch (e) { if (alive && mine === turn) fail(e); }
  }
  const fail = e => trouble(!navigator.onLine || e instanceof TypeError ? 'offline' : /voice_used/.test(e?.message) ? 'used' : 'busy');
  async function say(text, then) {
    const mine = ++turn; if (state !== 'starting') set('thinking');
    try {
      const mp3 = await (await call('/speak', JSON.stringify({ text }), 'application/json')).arrayBuffer(); if (mine !== turn || !ctx) return;
      const sound = await ctx.decodeAudioData(mp3); if (mine !== turn || !ctx) return;
      lastSaid = text; hush(); reset(); const s = ctx.createBufferSource(); s.buffer = sound; s.connect(outMeter); playing = s; set('speaking');
      s.onended = () => { if (playing !== s) return; playing = null; if (mine === turn && alive) then ? then() : listen(); }; s.start();
    } catch (e) { if (alive && mine === turn) fail(e); }
  }
  function hush() { const s = playing; playing = null; try { s?.stop(); } catch {} }
  function toggleMute() {
    muted = !muted; stream?.getAudioTracks().forEach(t => { t.enabled = !muted; }); mute.setAttribute('aria-pressed', muted); mute.innerHTML = svg(muted ? 'off' : 'mic'); mute.append(el('span', '', muted ? 'Unmute' : 'Mute'));
    if (['listening', 'hearing', 'muted'].includes(state)) listen();
  }

  /* ---------- when something goes wrong ---------- */
  function trouble(k) {
    if (!alive) return; turn++; hush(); micOff(); set('trouble'); const [t, d] = TROUBLE[k]; status.textContent = t; help.textContent = d; bar.hidden = true;
    const again = el('button', 'ask-hint', k === 'idle' ? 'Carry on' : 'Try again'), type = el('button', 'ask-hint', 'Type instead'); again.type = type.type = 'button';
    again.addEventListener('click', () => { retry.replaceChildren(); bar.hidden = false; muted = true; toggleMute(); stopper = new AbortController(); open(); }); type.addEventListener('click', () => stop(true));
    retry.replaceChildren(...(k === 'browser' || k === 'used' ? [type] : [again, type])); retry.firstChild.focus({ preventScroll: true });
  }
  const dropped = () => !closed && trouble('offline'), hidden = () => { if (document.hidden && !closed) trouble('idle'); };
  addEventListener('offline', dropped); document.addEventListener('visibilitychange', hidden);
  function stop(back) {
    if (!alive) return; alive = false; turn++; stopper.abort(); hush(); micOff(); cancelAnimationFrame(raf);
    removeEventListener('offline', dropped); document.removeEventListener('visibilitychange', hidden); view.remove(); box.classList.remove('is-voice'); onEnd(back);
  }

  /* ---------- the picture around the bot: each state moves in its own way ---------- */
  const g = art.getContext('2d'), bins = new Uint8Array(128), css = getComputedStyle(box), copper = css.getPropertyValue('--accent').trim() || '#c98f66', stone = '#cfc7b6';
  function level(m) { if (!m) return 0; m.getByteTimeDomainData(bins); let s = 0; for (const v of bins) s += (v - 128) ** 2; return Math.sqrt(s / bins.length) / 128; }
  let raf = 0, lv = 0, mix = { listen: 0, think: 0, speak: 0 }, T = 0, lastT = 0;
  const bands = new Float32Array(32);
  function paint(now) {
    raf = requestAnimationFrame(paint); const dt = Math.min(0.05, (now - lastT) / 1000 || 0); lastT = now; T += still ? 0 : dt;
    const w = art.clientWidth, px = Math.min(2, devicePixelRatio || 1); if (!w) return; if (art.width !== Math.round(w * px)) art.width = art.height = Math.round(w * px);
    const meter = state === 'speaking' ? outMeter : ['listening', 'hearing'].includes(state) && !muted ? micMeter : null, want = Math.min(1, level(meter) * (meter === micMeter ? 7 : 4.5));
    lv += (want - lv) * Math.min(1, dt * (want > lv ? 18 : 7)); if (meter) meter.getByteFrequencyData(bins); else bins.fill(0);
    for (let i = 0; i < 32; i++) bands[i] += (bins[2 + i * 2] / 255 - bands[i]) * Math.min(1, dt * 16);
    const to = { listen: +['listening', 'hearing', 'starting'].includes(state), think: +(state === 'thinking'), speak: +(state === 'speaking') }; for (const k in mix) mix[k] += (to[k] - mix[k]) * Math.min(1, dt * 7);
    g.setTransform(px, 0, 0, px, w * px / 2, w * px / 2); g.clearRect(-w, -w, w * 2, w * 2); const R = w * 0.3; g.lineCap = 'round';
    /* quiet base ring, always there */
    g.globalAlpha = 0.35; g.strokeStyle = stone; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke();
    if (mix.listen > 0.01) for (let i = 0; i < 64; i++) {                       /* listening: fine lines that reach out with the visitor's voice */
      const a = i / 64 * Math.PI * 2 - Math.PI / 2, b = bands[i < 32 ? i : 63 - i], len = (4 + Math.sin(T * 1.8 + i * 0.3) * 1.6 + b * w * 0.15 * (0.4 + lv)) * mix.listen, r0 = R + 7;
      g.globalAlpha = (0.4 + b * 0.6) * mix.listen; g.strokeStyle = b > 0.28 ? copper : stone; g.lineWidth = 2; g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * (r0 + len), Math.sin(a) * (r0 + len)); g.stroke();
    }
    if (mix.think > 0.01) for (let k = 0; k < 3; k++) for (let i = 0; i < 16; i++) {  /* thinking: three trails of dots going round */
      const a = T * (1.9 + k * 0.35) + k * 2.1 - i * 0.085, r = R + 13 + k * 7; g.globalAlpha = mix.think * (1 - i / 16) * 0.9; g.fillStyle = k === 1 ? stone : copper; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 3.1 - i * 0.14, 0, 7); g.fill();
    }
    if (mix.speak > 0.01) for (let k = 2; k >= 0; k--) {                        /* speaking: soft copper waves that swell with the AI's voice */
      g.beginPath(); for (let i = 0; i <= 90; i++) { const a = i / 90 * Math.PI * 2, r = R + 5 + k * 8 * (0.5 + lv) + (Math.sin(a * 3 + T * (1.6 + k * 0.5) + k) + Math.sin(a * 5 - T * 1.3 + k * 2) * 0.6) * (1.5 + lv * w * 0.035) + lv * w * 0.045; i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); g.fillStyle = copper; g.globalAlpha = mix.speak * (0.07 + k * 0.01); g.fill(); g.globalAlpha = mix.speak * (0.95 - k * 0.3); g.strokeStyle = copper; g.lineWidth = 2; g.stroke();
    }
    g.globalAlpha = 1; if (mouth) { const m = mix.speak * lv; mouth.setAttribute('d', [15, 21, 27, 33].map((x, i) => `M${x} 34.5v${-(mix.speak > 0.2 ? 1.2 + m * (4 + 4.5 * Math.min(1, bands[1 + i * 4] * 1.4)) : [2.5, 5, 3.5, 7][i]).toFixed(2)}`).join('')); }
  }
  raf = requestAnimationFrame(paint); open();
  return { stop };
}
