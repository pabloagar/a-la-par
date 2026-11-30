/** Avisos suaves: un tono corto y, donde se pueda (Android), una vibración breve. */
let audio: AudioContext | null = null

/** Los navegadores sólo dejan sonar audio después de un toque; esto lo prepara. */
export function primeAudio() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
  } catch {
    audio = null
  }
}

export function chime(kind: 'end' | 'phase' = 'end') {
  try {
    navigator.vibrate?.(kind === 'end' ? [120, 80, 120] : 90)
  } catch {
    /* sin vibración */
  }
  if (!audio) return
  const notes = kind === 'end' ? [587.33, 783.99] : [659.25]
  notes.forEach((freq, i) => {
    const start = audio!.currentTime + i * 0.18
    const osc = audio!.createOscillator()
    const gain = audio!.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.6)
    osc.connect(gain).connect(audio!.destination)
    osc.start(start)
    osc.stop(start + 0.65)
  })
}
