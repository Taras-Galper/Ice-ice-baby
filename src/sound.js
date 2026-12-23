// Every sound is synthesised, and only in answer to something the player did.
let ctx, out, hum, on = true
export function wake() {
  if (!ctx) try {
    ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = on ? 0.5 : 0; out.connect(ctx.destination)
    const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), o = ctx.createOscillator(), og = ctx.createGain()
    hum = ctx.createGain(); hum.gain.value = 0; n.buffer = b; n.loop = true; f.type = 'lowpass'; f.frequency.value = 420; o.frequency.value = 58; og.gain.value = 0.35
    n.connect(f).connect(hum); o.connect(og).connect(hum); hum.connect(out); n.start(); o.start(); wake.noise = b
  } catch { ctx = null }
  if (ctx?.state === 'suspended') ctx.resume().catch(() => {})
}
export const setSound = v => { on = v; if (ctx) out.gain.setTargetAtTime(v ? 0.5 : 0, ctx.currentTime, 0.03) }
export const pouring = v => { if (ctx) hum.gain.setTargetAtTime(v ? 0.22 : 0, ctx.currentTime, v ? 0.06 : 0.12) }
const tone = (f, at, len, vol, type = 'sine') => {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain()
  o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.05)
}
export const play = {
  tap() { if (ctx) { tone(1900, 0, 0.09, 0.12); tone(3120, 0, 0.05, 0.05) } },
  crumbs() { if (ctx) for (let i = 0; i < 26; i++) tone(2600 + Math.random() * 3800, 0.45 + Math.random() * 0.75, 0.03, 0.035, 'triangle') },
  tick() { if (ctx) tone(1200, 0, 0.04, 0.1) },
  bell() { if (ctx) [1568, 3140, 4710, 6300].forEach((f, i) => tone(f, 0, 1.3 - i * 0.25, 0.16 / (i + 1))) },
  count(k) { if (ctx) tone(500 + 900 * k, 0, 0.05, 0.05, 'triangle') },
  chime() { if (ctx) [1175, 1568, 2350].forEach((f, i) => tone(f, i * 0.07, 0.6, 0.11, 'triangle')) },
  flourish() { if (ctx) { [784, 988, 1175, 1568, 1976, 2350, 3136].forEach((f, i) => tone(f, i * 0.075, 0.9, 0.11, 'triangle')); [1568, 1976, 2350].forEach(f => tone(f, 0.62, 1.8, 0.09)) } },
  rain(n) { if (ctx) for (let i = 0; i < Math.min(70, n / 3); i++) tone(3000 + Math.random() * 4200, 0.65 + Math.random() * 1.5, 0.025, 0.022, 'triangle') },
  slip() { if (ctx) { const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(130, t + 1); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07, t + 0.5); g.gain.linearRampToValueAtTime(0, t + 1.05); o.connect(g).connect(out); o.start(t); o.stop(t + 1.1) } },
  splat() {
    if (!ctx) return
    const t = ctx.currentTime, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
    n.buffer = wake.noise; f.type = 'lowpass'; f.Q.value = 4; f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(180, t + 0.22)
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); n.connect(f).connect(g).connect(out); n.start(t, Math.random()); n.stop(t + 0.32); tone(85, 0, 0.16, 0.35)
  },
  click() { if (ctx) { tone(240, 0, 0.05, 0.25, 'square'); tone(2100, 0, 0.02, 0.08) } },
  good() { if (ctx) [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.15 + i * 0.08, 0.5, 0.12, 'triangle')) },
  bad() { if (ctx) [330, 262].forEach((f, i) => tone(f, 0.15 + i * 0.16, 0.4, 0.14, 'triangle')) },
}
