/** Rough spoken length until the real clip arrives. */
export const guessSeconds = (text: string) => Math.max(1, Math.round((text.length / 13) * 10) / 10);
