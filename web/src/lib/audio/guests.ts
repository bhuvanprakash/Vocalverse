import { showConductor } from "@/lib/audio/conductor";
import { vocalEngine } from "@/lib/audio/engine";
import type { Guest } from "@/lib/director/scene";
import { requestSpeech } from "@/lib/project/assets";
import { firstVoice } from "@/lib/project/cast";
import { useShowStore } from "@/lib/store/show";

/** What each thing says when it walks on, and what that means. Sarvam writes the line for anything it builds itself. */
const LINES: Record<string, [string, string]> = {
  butterfly: ["अरे वाह, यहाँ तो रोशनी भी है! मैं ज़रा सा नाचूँ क्या?", "Oh wow, there are lights here! May I dance a little?"],
  tiger: ["डरो मत, मैं टिकट लेकर आया हूँ। बस खिड़की वाली सीट चाहिए।", "Don't be scared, I bought a ticket. I only want the window seat."],
  lion: ["जंगल का राजा हूँ, पर लाइन में लगना पड़ेगा, है ना?", "I am king of the jungle, but I still have to queue, don't I?"],
  elephant: ["भाई साहब, मेरे लिए दो डिब्बे बुक कर दीजिए।", "Sir, please book two coaches for me."],
  cat: ["म्याऊँ! दूध वाली चाय है, या सिर्फ़ चाय?", "Meow! Is there milk in that tea, or only tea?"],
  dog: ["भौं! मैं तो बस सबसे मिलने आया हूँ।", "Woof! I just came to meet everyone."],
  cow: ["मैं पटरी पर नहीं, इस बार प्लेटफ़ॉर्म पर हूँ।", "This time I'm on the platform, not on the track."],
  monkey: ["केला किसके पास है? मैं पूछ रहा हूँ, बस पूछ रहा हूँ।", "Who has a banana? I'm asking, only asking."],
  bird: ["ऊपर से सब कुछ दिखता है, ट्रेन अभी भी लेट है।", "I can see everything from up here. The train is still late."],
  parrot: ["यात्रीगण कृपया ध्यान दें! अरे, मैंने सीख लिया!", "Attention passengers! Look, I learned it!"],
  rabbit: ["जल्दी, जल्दी! मैं हमेशा लेट हो जाता हूँ।", "Hurry, hurry! I am always late."], mouse: ["चुप! बिल्ली को मत बताना कि मैं यहाँ हूँ।", "Shh! Don't tell the cat I'm here."], frog: ["टर्र! बारिश कब होगी? मेरा गला तैयार है।", "Ribbit! When does it rain? My throat is ready."],
  fish: ["पानी कहाँ है? कोई बात नहीं, चाय चलेगी।", "Where is the water? Never mind, tea will do."], insect: ["भिन भिन! कान इधर लाओ, एक राज़ बताऊँ।", "Bzzz! Bring your ear here, I'll tell you a secret."],
  balloon: ["मुझे पकड़ो, नहीं तो मैं चाँद तक चला जाऊँगा!", "Hold me, or I'll float off to the moon!"], kite: ["ढील दो, ढील दो! आज आसमान मेरा है!", "More string, more string! The sky is mine today!"],
  king: ["हमारे लिए लाल कालीन कहाँ है? अच्छा, प्लेटफ़ॉर्म ही सही।", "Where is our red carpet? Fine, a platform will do."], wizard: ["अबरा का डबरा! ट्रेन समय पर आ जाए! ... नहीं हुआ।", "Abracadabra! Let the train be on time! ... No."],
  clown: ["मैं तो सीरियस हूँ, मेरी नाक ही लाल है।", "I am serious, only my nose is red."], astronaut: ["ह्यूस्टन, यहाँ चाय मिल रही है। मैं वापस नहीं आ रहा।", "Houston, they have tea here. I'm not coming back."],
  robot: ["बीप। भावना लोड हो रही है। लीजिए, खुशी मिल गई।", "Beep. Loading feelings. There, I found happiness."], alien: ["हम शांति से आए हैं। और समोसे के लिए।", "We come in peace. And for samosas."], ghost: ["हू! डरे नहीं? मैंने पूरी रात अभ्यास किया था।", "Boo! Not scared? I practised all night."],
  rocket: ["तीन, दो, एक... रुको, सीट बेल्ट!", "Three, two, one... wait, seat belt!"], snowman: ["गर्मी बढ़ रही है क्या, या मैं घबरा रहा हूँ?", "Is it getting warm, or am I just nervous?"],
  auto: ["मीटर से नहीं जाऊँगा, पर आपके लिए सोच सकता हूँ।", "I don't go by the meter, but for you I'll think about it."], cooker: ["बस एक सीटी और, फिर मैं शांत हो जाऊँगा।", "Just one more whistle, then I'll calm down."], kettle: ["मैं उबल नहीं रही, मैं गा रही हूँ!", "I'm not boiling, I'm singing!"],
  dragon: ["आग नहीं, बस चाय गरम करने आया हूँ।", "No fire today, I'm only here to heat the tea."], dinosaur: ["करोड़ों साल से इसी ट्रेन का इंतज़ार कर रहा हूँ।", "I have been waiting for this train for millions of years."],
  peacock: ["बारिश शुरू होते ही मेरा शो शुरू!", "The moment it rains, my show begins!"], horse: ["ट्रेन से रेस? चलो, तीन तक गिनो!", "Race the train? Fine, count to three!"], giraffe: ["यहाँ से मुंबई तक दिख रहा है। ट्रेन नहीं दिख रही।", "I can see all the way to Mumbai. No train, though."],
  car: ["ट्रैफ़िक से भागकर आई हूँ, यहाँ भी इंतज़ार?", "I ran away from traffic, and there's waiting here too?"], bus: ["आगे बढ़ो, आगे बढ़ो! पीछे सब खाली है!", "Move ahead, move ahead! It's all empty at the back!"], "taj mahal": ["इस बार मैं घूमने आया हूँ, लोग बहुत आ गए मुझे देखने।", "This time I'm the tourist. Enough people have come to see me."],
  penguin: ["इतनी गर्मी? मैंने तो कोट पहन रखा है!", "So hot? And I'm wearing my coat!"], camel: ["पानी? नहीं, मैं पिछले हफ़्ते पी चुका हूँ।", "Water? No thanks, I had some last week."],
  umbrella: ["मुझे खोलो, मेरा भी मन करता है।", "Open me up, I have wishes too."], tree: ["मैं हिलता नहीं, इसीलिए मेरी ट्रेन कभी नहीं छूटती।", "I never move, so I never miss a train."],
};
export function lineOf(g: Guest): { text: string; en: string } {
  if (g.says) return { text: g.says, en: g.en || g.says };
  const known = LINES[g.kind];
  return known ? { text: known[0], en: known[1] } : { text: "नमस्ते! मुझे भी इस नाटक में एक रोल मिल गया!", en: "Hello! I got a part in this play too!" };
}

export const guestKey = (g: Guest) => `guest:${g.kind}:${lineOf(g).text}`;

let turn = 0;
/** A guest says its line: aloud when voices are on, as a caption either way. The same line is only ever voiced once. */
export async function speakGuest(g: Guest): Promise<void> {
  const mine = (turn += 1), { text, en } = lineOf(g), store = useShowStore.getState(), key = guestKey(g);
  store.setGuestLine({ id: g.id, label: g.name, text: store.captionLang === "en" ? en : text });
  let seconds = 0;
  if (vocalEngine.unlocked) {
    try {
      if (!vocalEngine.hasBuffer(key)) {
        const seed = [...g.kind + g.name].reduce((n, c) => n + c.charCodeAt(0), 0);
        const said = await requestSpeech({ text, language: "hi-IN", voice: { speaker: firstVoice(null, "hi-IN", seed), pitch: 0, pace: 1, loudness: 1 } });
        await vocalEngine.loadBufferFrom(key, said.blob);
      }
      const now = useShowStore.getState();
      // Somebody newer is speaking, or the show has moved on.
      if (mine !== turn || !now.playing || now.paused || !now.scene.guests.some((x) => x.id === g.id)) return;
      seconds = vocalEngine.durationOf(key);
      showConductor.interrupt(seconds);
      vocalEngine.playGuest(g.id, key);
    } catch { /* Without a voice it still has its caption. */ }
  }
  setTimeout(() => { if (mine === turn) useShowStore.getState().setGuestLine(null); }, Math.max(seconds + 0.6, 4.5) * 1000);
}
