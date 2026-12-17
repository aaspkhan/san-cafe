let ctx
// short "ding-ding" for new kitchen orders (no audio file needed)
export function ding() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)()
    const play = (freq, at) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'sine'
      o.frequency.value = freq
      g.gain.setValueAtTime(0.0001, ctx.currentTime + at)
      g.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + at + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.5)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + at)
      o.stop(ctx.currentTime + at + 0.55)
    }
    play(880, 0)
    play(1175, 0.18)
  } catch { /* sound not available */ }
}
export function unlockAudio() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)()
    if (ctx.state === 'suspended') ctx.resume()
  } catch { /* ignore */ }
}
