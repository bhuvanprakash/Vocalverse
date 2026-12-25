export type Strip = { id: string, gain: number, pan: number, mute: boolean, solo: boolean }
function clamp(n: number, low: number, high: number) {
  return Number.isFinite(n) ? Math.max(low, Math.min(high, n)) : 0
}
export function resolveMix(strips: readonly Strip[]) {
  const solo = strips.some(s => s.solo)
  return strips.map(s => ({
    id: s.id,
    gain: s.mute || (solo && !s.solo) ? 0 : clamp(s.gain, 0, 1),
    pan: clamp(s.pan, -1, 1)
  }))
}
