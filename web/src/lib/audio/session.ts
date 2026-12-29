type Session = { type: "auto" | "playback" };
let mic: MediaStream | null = null;

const use = (type: Session["type"]) => {
  const session = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { audioSession?: Session }).audioSession;
  try { if (session && session.type !== type) session.type = type; } catch { /* Only Safari has this, and it may refuse. */ }
};

/** An iPhone on silent mutes web pages. This says we are a player, like a video, unless a microphone is open, which that would cut off. */
export const playAloud = () => { if (!mic?.getTracks().some((t) => t.readyState === "live")) use("playback"); };

export async function openMic(audio: MediaTrackConstraints | true): Promise<MediaStream> {
  use("auto");
  return (mic = await navigator.mediaDevices.getUserMedia({ audio }));
}
