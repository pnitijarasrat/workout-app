const lateMs = 1000

let context: AudioContext | null = null

/** Gets sound ready. Browsers allow that only during a tap, so call it from one. */
export function prepareSound(): void {
  try {
    // Ambient sound mixes with music rather than pausing it, but obeys the silent switch.
    const { audioSession } = navigator as Navigator & { audioSession?: { type: string } }
    if (audioSession) audioSession.type = 'ambient'
    context ??= new AudioContext()
    if (context.state !== 'running') context.resume().catch(() => {})
  } catch {
    // Without sound, the rest bar still shows the end.
  }
}

/** Beeps once for a moment that has just come, or stays silent if sound isn't ready in time. */
export async function beepFor(moment: number): Promise<void> {
  if (!context) return
  try {
    if (context.state !== 'running') await context.resume()
    // The phone may have slept through the moment, or held the sound back until now.
    if (Date.now() - moment > lateMs) return
    const tone = context.createOscillator()
    const volume = context.createGain()
    tone.frequency.value = 880
    volume.gain.value = 0.5
    tone.connect(volume).connect(context.destination)
    tone.start()
    tone.stop(context.currentTime + 0.25)
  } catch {
    // Without sound, the rest bar still shows the end.
  }
}
