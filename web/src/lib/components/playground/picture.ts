/** One moment of sound as a column of light. Gold while it is a person, ember red once it is not. */
export function paintSound(g: CanvasRenderingContext2D, ear: AnalyserNode, bins: Uint8Array<ArrayBuffer>, x: number, width: number, become: number) {
  ear.getByteFrequencyData(bins);
  const h = g.canvas.height;
  for (let y = 0; y < h; y += 1) {
    const hz = 50 * (9000 / 50) ** (1 - y / h), v = Math.max(0, (bins[Math.round((hz / ear.context.sampleRate) * ear.fftSize)] ?? 0) / 255 - 0.3) / 0.6;
    g.fillStyle = `rgb(${Math.round(14 + v * 241)} ${Math.round(16 + v * (196 - 96 * become))} ${Math.round(32 + v * (60 + 20 * become))})`;
    g.fillRect(x, y, width, 1);
  }
}
