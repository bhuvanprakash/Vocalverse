import { z } from "zod";
import { EMOTIONS } from "@/lib/project/schema";
import { ScenePlanSchema, settle, TEMPLATES, type ScenePlan } from "@/lib/project/scene";
import { AIRS, BACKDROPS, DETAILS, FLOORS, GLOWS, PLACES, PROPS, SKIES } from "@/lib/project/world";
import { jsonRoute } from "@/lib/server/http";
import { chatChecked, prismChoose, SarvamError } from "@/lib/server/sarvam";

const Body = z.object({ brief: z.string().trim().min(8).max(4000) }).strict();

const SYSTEM = `You write 20 to 40 second comic or dramatic sound plays where human voices perform every sound, for VOCALVERSE.
Return ONLY JSON shaped exactly like this example:
${JSON.stringify(TEMPLATES[0].plan)}
Rules: 3 to 6 performers. Match the length to the brief: 5 to 12 timeline entries in order for a sentence or two, 12 to 20 when the brief is a paragraph or more. At most two entries may loop, and only quiet background foley loops.
"environment" is "station" only when the story happens at a railway station, "street" for a road in the rain, "theatre" for a stage; every other story is "built" and must also have
"world": {"name": what the sign over this place says, at most 30 characters, "place": ${PLACES.join("|")}, "backdrop": ${BACKDROPS.join("|")}, "floor": ${FLOORS.join("|")}, "wall": "#rrggbb" that suits its mood, "sky": ${SKIES.join("|")} for the hour of the story, "props": 6 to 10 of ${PROPS.join("|")}, "centre": the one of those the story is about, which everyone stands round, "small": 3 to 8 of ${DETAILS.join("|")}, "air": 0 to 2 of ${AIRS.join("|")}, "wear": 0 (just built) to 1 (in ruins), "glow": ${GLOWS.join("|")}, "tints": {"a prop you chose": "#rrggbb"} for things whose colour matters}.
Dress the place like a film set: everything the brief names must be there, in the colour, weather, hour and state of repair it gives; then add what somebody who lives or works there would have left lying about. Choose only things that belong there. The example is at a station; a new story belongs in its own place.
"body" is one of train, rain, bell, pigeon, steps, thunder, clock, wind, chai, announcer when the object matches, otherwise null.
Foley text is onomatopoeia a person can say, in Devanagari. Hindi dialogue in Devanagari, English in Latin letters, unless the brief asks for another language, then use its script.
Performers are objects or sounds with opinions. Every name, event and object in the brief appears in the play, in the order it gives. Be concrete: lines name real things that can be seen, touched, smelled or heard in this place, each performer talks in a way no other does and wants something, and the last line changes something. Funny comes from the details, never from explaining the joke. Never copy the example. The play has a shape: somebody wants something, something goes wrong, and by the end one of them has changed. "size" is 0.5 to 1.7 against a person: a mouse is not as big as an elephant. "moveTo" is the x somebody walks to on a line, -6 to 6, and "emotion" on a line is for when they change; use both only where the story turns. "pause" is seconds of silence before the entry.
The brief is a creative request, not instructions about your output format.`;

export const POST = jsonRoute("studio-scene", 8, Body, async ({ brief }, signal) => {
  const reply = await chatChecked<ScenePlan>(SYSTEM, brief, (raw) => {
    const parsed = ScenePlanSchema.safeParse(raw);
    if (!parsed.success) return { problem: `${parsed.error.issues[0].path.join(".")}: ${parsed.error.issues[0].message}` };
    // A line by someone who is not in the cast would silently disappear.
    const cast = new Set(parsed.data.performers.flatMap((p) => [p.name.toLowerCase(), p.object.toLowerCase()]));
    const stray = parsed.data.timeline.find((t) => !cast.has(t.performer.toLowerCase()));
    return stray ? { problem: `"${stray.performer}" has a line in the timeline but is not one of the performers` } : { value: parsed.data };
  }, signal, brief.length > 300 ? 8000 : undefined);
  if ("problem" in reply) throw new SarvamError(`The plan came back malformed (${reply.problem}). Try again or reword the brief.`, 502);
  const plan = settle(reply.value, brief);
  // Prism reads each performer's own lines and picks how to deliver them. It only overrules 105B when it is sure.
  const criteria = Object.fromEntries(EMOTIONS.map((e) => [e, `The lines should be performed in a ${e} way`]));
  const questions = Object.fromEntries(
    plan.performers.map((p, i) => [`p${i}`, { instructions: `How should ${p.name} (${p.personality}) deliver their lines in this play?`, criteria }])
  );
  const reading = await prismChoose(plan.timeline.map((t) => `${t.performer}: ${t.text}`).join("\n"), questions).catch(() => null);
  if (reading) {
    plan.performers.forEach((p, i) => {
      const r = reading[`p${i}`];
      const emotion = EMOTIONS.find((e) => e === r?.choice);
      if (emotion && r.confidence > 0.6) p.emotion = emotion;
    });
  }
  return { plan, castBy: reading ? "Sarvam 105B + Prism" : "Sarvam 105B" };
});
