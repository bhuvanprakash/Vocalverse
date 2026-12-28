import { AudioLines, Bell, Bird, BookOpenText, Bot, BrainCircuit, CarFront, Clock, CloudLightning, CloudRain, Cog, Drama, EarOff, FileText, Fingerprint, FlaskConical, Footprints, Gauge, Hash, House, Languages, Lightbulb, Link2, Mic, PawPrint, Repeat, RotateCcw, Smile, Split, TrainFront, UserRound, UsersRound, Wind, type LucideIcon } from "lucide-react";
import type { Category } from "@/lib/lab/experiments";
import type { ActorId } from "@/lib/types";

export const TEST_ICON: Record<Category, LucideIcon> = {
  onomatopoeia: AudioLines, "non-lexical": Smile, repetition: Repeat, foley: TrainFront, emotion: Drama, character: UserRound,
  multilingual: Languages, pronunciation: Hash, rhythm: Gauge, continuity: Link2, latency: Clock, reproducibility: RotateCcw,
};
export const KIND_ICON: Record<string, LucideIcon> = { Transport: CarFront, Weather: CloudRain, Household: House, Animals: PawPrint, "Human environment": UsersRound, Machinery: Cog };
export const SOUND_ICON: Partial<Record<ActorId, LucideIcon>> = { train: TrainFront, rain: CloudRain, bell: Bell, pigeon: Bird, steps: Footprints, thunder: CloudLightning, clock: Clock, wind: Wind };
export const PRODUCT_ICON: Record<string, LucideIcon> = { Bulbul: AudioLines, "Sarvam 105B": BrainCircuit, "Document AI": FileText, Dictate: BookOpenText, Saaras: Mic, Mayura: Languages, "Sarvam Prism": Split, Dubbing: Bot };
export const TAB_ICON: Record<string, LucideIcon> = { findings: Lightbulb, experiments: FlaskConical, foley: TrainFront, voices: Fingerprint, challenge: EarOff, report: FileText, products: BrainCircuit };
