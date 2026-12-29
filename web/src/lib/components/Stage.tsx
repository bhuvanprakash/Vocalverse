"use client";

import Link from "next/link";
import React, { Component, useEffect, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Eye, Play, Pause, RotateCcw, FastForward, TrainFront, PenLine } from "lucide-react";
import { motion } from "motion/react";
import { StationScene } from "@/lib/stage/station";
import { controls } from "@/lib/audio/controls";
import type { Guest, SceneState } from "@/lib/director/scene";
import type { ActorId, ActorState, LightingTheme, ShowAct } from "@/lib/types";

class WebGLErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

interface StageProps {
  act: ShowAct;
  playing: boolean;
  paused: boolean;
  revealed: boolean;
  lighting: LightingTheme;
  actors: ActorState[];
  selectedActor: ActorId | null;
  activeCaptionActor: ActorId | null;
  activeCaptionLabel: string | null;
  activeCaptionText: string | null;
  captionsEnabled: boolean;
  reducedMotion: boolean;
  scene: SceneState;
  guestLine: { id: string; label: string; text: string } | null;
  onSelectGuest: (g: Guest) => void;
  onSelectActor: (id: ActorId) => void;
  onTickTransport: (dt: number) => void;
  onReveal: () => void;
  onSkipToStrike: () => void;
  onPauseToggle: () => void;
  onReplay: () => void;
  /** Opens the slider that turns a voice into its object. Left out while nobody is on stage. */
  onBecome?: () => void;
  /** Something else has the bottom of the screen. */
  quiet?: boolean;
}

function SvgFallbackStage({
  actors,
  revealed,
  selectedActor,
  onSelectActor,
}: {
  actors: ActorState[];
  revealed: boolean;
  selectedActor: ActorId | null;
  onSelectActor: (id: ActorId) => void;
}) {
  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center bg-[#15172B] p-6">
      <svg
        viewBox="0 0 960 460"
        className="w-full max-w-4xl rounded-2xl border border-[#FFCA58]/30 shadow-2xl"
        role="img"
        aria-label="Interactive Platform Zero cutaway fallback stage"
      >
        <rect width="960" height="460" fill="#15172B" />
        <rect x="0" y="0" width="60" height="460" fill="#8F1D2C" />
        <rect x="900" y="0" width="60" height="460" fill="#8F1D2C" />
        <ellipse cx="480" cy="400" rx="390" ry="38" fill="#242742" />
        <rect x="330" y="42" width="300" height="62" rx="10" fill="#FFCA58" stroke="#15172B" strokeWidth="4" />
        <text x="480" y="69" textAnchor="middle" fill="#15172B" fontSize="18" fontWeight="900">प्लेटफ़ॉर्म ज़ीरो</text>
        <text x="480" y="92" textAnchor="middle" fill="#15172B" fontSize="13" fontWeight="800" letterSpacing="2">
          PLATFORM ZERO · CUTAWAY
        </text>
        {actors.map((a, idx) => {
          const x = 130 + (idx % 5) * 175;
          const y = idx < 5 ? 210 : 325;
          const isSel = selectedActor === a.id;
          return (
            <g
              key={a.id}
              transform={`translate(${x}, ${y})`}
              onClick={() => onSelectActor(a.id)}
              style={{ cursor: "pointer" }}
            >
              <circle
                r={isSel ? 34 : 28}
                fill={a.mute ? "#3A3E63" : idx % 2 === 0 ? "#E4414C" : "#9B78FF"}
                stroke={isSel ? "#FFCA58" : "#FFF1D6"}
                strokeWidth={isSel ? 4 : 1.5}
              />
              <rect x="-10" y="4" width="20" height={a.mute ? 2 : 7} rx="2" fill="#FFF1D6" />
              <text y="50" textAnchor="middle" fill="#FFF1D6" fontSize="12" fontWeight="700">
                {a.name}
              </text>
              {revealed && (
                <text y="64" textAnchor="middle" fill="#FFCA58" fontSize="10">
                  {a.role}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <p className="mt-3 text-xs text-[#FFF1D6]/70">
        WebGL unavailable — interactive SVG cutaway active. Click any performer to inspect.
      </p>
    </div>
  );
}

/** A new place or sky takes a moment to build, so the lights go down first and come up on it. */
function useBlackout(scene: SceneState): [SceneState, boolean] {
  const [set, setSet] = useState({ place: scene.place, sky: scene.sky }), changing = set.place !== scene.place || set.sky !== scene.sky, [dark, setDark] = useState(false);
  useEffect(() => {
    if (!changing) return;
    setDark(true);
    const t = setTimeout(() => setSet({ place: scene.place, sky: scene.sky }), 380);
    return () => clearTimeout(t);
  }, [changing, scene.place, scene.sky]);
  useEffect(() => {
    if (changing || !dark) return;
    // Two drawn frames, so the lights only come up on a finished picture.
    let id = requestAnimationFrame(() => { id = requestAnimationFrame(() => { id = requestAnimationFrame(() => setDark(false)); }); });
    return () => cancelAnimationFrame(id);
  }, [changing, dark]);
  return [changing ? { ...scene, ...set } : scene, dark];
}

export function Stage(props: StageProps) {
  const [scene, dark] = useBlackout(props.scene);
  const [webglSupported, setWebglSupported] = useState(true);

  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
      if (!gl) setWebglSupported(false);
    } catch {
      setWebglSupported(false);
    }
  }, []);

  return (
    <div className="relative w-full h-full min-h-[420px] bg-[#15172B] overflow-hidden select-none">
      {webglSupported ? (
        <WebGLErrorBoundary
          fallback={
            <SvgFallbackStage
              actors={props.actors}
              revealed={props.revealed}
              selectedActor={props.selectedActor}
              onSelectActor={props.onSelectActor}
            />
          }
        >
          <Canvas
            shadows="soft"
            camera={{ position: [-1.7, 2.3, 9.2], fov: 36 }}
            dpr={[1, 1.25]}
            gl={{ antialias: true, toneMapping: 4, toneMappingExposure: 1.12 }}
            onPointerMissed={() => {}}
          >
            <StationScene
              actors={props.actors}
              lighting={props.lighting}
              revealed={props.revealed}
              revealSeconds={controls.revealSeconds}
              focus={controls.focus}
              becoming={() => controls.becoming}
              selectedActor={props.selectedActor}
              activeCaptionActor={props.activeCaptionActor}
              reducedMotion={props.reducedMotion}
              onSelectActor={props.onSelectActor}
              onTickTransport={props.onTickTransport}
              scene={scene}
              guestSpeaking={props.guestLine?.id ?? null}
              onSelectGuest={props.onSelectGuest}
            />
          </Canvas>
        </WebGLErrorBoundary>
      ) : (
        <SvgFallbackStage
          actors={props.actors}
          revealed={props.revealed}
          selectedActor={props.selectedActor}
          onSelectActor={props.onSelectActor}
        />
      )}

      {/* Soft theatrical vignette framing the miniature stage */}
      <div className="pointer-events-none absolute inset-0 z-10 theatre-vignette" />

      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 z-10 bg-[#090A12] transition-opacity ${dark ? "opacity-100 duration-300" : "opacity-0 duration-700"}`} />

      {/* A title over the open shot, gone before the first voice. */}
      {props.act === "intro" && !props.revealed && (
        <motion.p
          initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration: 3, times: [0, 0.2, 0.7, 1] }}
          className="pointer-events-none absolute inset-x-0 top-[16%] z-10 px-6 text-center font-display text-3xl font-bold text-[#FFF1D6] [text-shadow:0_2px_24px_#090A12] sm:text-5xl"
        >
          Act I: the late train
        </motion.p>
      )}

      {/* Captions strip */}
      {props.captionsEnabled && (props.activeCaptionText || props.guestLine) && (
        <div
          aria-live="polite"
          className={`pointer-events-none absolute ${props.onBecome ? "bottom-48" : "bottom-[7.75rem]"} sm:bottom-24 left-1/2 -translate-x-1/2 z-20 max-w-2xl w-[calc(100%-2rem)] text-center`}
        >
          <div className="inline-block rounded-2xl border border-[#FFCA58]/35 bg-[#15172B]/90 backdrop-blur px-5 py-2.5 shadow-xl">
            <span className="mr-2 text-xs font-bold text-[#54D6A5]">
              {props.activeCaptionText ? props.activeCaptionLabel : props.guestLine?.label}
            </span>
            <span className="text-sm sm:text-base font-medium text-[#FFF1D6]">
              {props.activeCaptionText ?? props.guestLine?.text}
            </span>
          </div>
        </div>
      )}

      {/* Primary Act CTA */}
      <div hidden={props.act === "blackout" || props.quiet} className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex [&[hidden]]:hidden flex-wrap items-center justify-center gap-2.5 w-[calc(100%-1.5rem)]">
        {!props.revealed && (props.act === "intro" || props.act === "strike") && (
          <button
            type="button"
            onClick={props.onSkipToStrike}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#FFF1D6]/25 bg-[#15172B]/90 hover:border-[#FFCA58] px-4 py-2 text-xs font-semibold text-[#FFF1D6] focus:outline-none focus:ring-2 focus:ring-[#FFCA58]"
          >
            <FastForward className="w-3.5 h-3.5 text-[#FFCA58]" aria-hidden="true" />
            <span>{props.act === "intro" ? "Skip to the breakdown" : "Restart the breakdown"}</span>
          </button>
        )}

        {!props.revealed && props.act !== "intro" && (
          <button
            type="button"
            onClick={props.onReveal}
            className={`inline-flex items-center gap-2 rounded-full bg-[#FFCA58] hover:bg-[#ffd985] font-bold text-[#15172B] ${props.act === "reveal" ? "px-9 py-4 text-base sm:text-xl shadow-[0_0_48px_rgba(255,202,88,0.65)]" : "min-h-10 px-5 text-sm"} focus:outline-none focus:ring-2 focus:ring-[#FFF1D6] transition`}
          >
            <Eye className="w-4 h-4" aria-hidden="true" />
            <span>Reveal the cast</span>
          </button>
        )}

        {props.onBecome && (
          <Link href="/studio" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#FFCA58] px-6 text-base font-bold text-[#15172B] shadow-lg hover:bg-[#ffd985] focus:outline-none focus:ring-2 focus:ring-[#FFF1D6]">
            <PenLine className="h-5 w-5" aria-hidden="true" />Now make your own
          </Link>
        )}
        {props.onBecome && (
          <button type="button" onClick={props.onBecome} className="inline-flex min-h-12 items-center gap-2 rounded-full border-2 border-[#FFCA58] bg-[#15172B]/90 px-5 text-sm font-bold text-[#FFCA58] hover:bg-[#2A2F57] focus:outline-none focus:ring-2 focus:ring-[#FFF1D6]">
            <TrainFront className="h-4 w-4" aria-hidden="true" />Turn a voice into a train
          </button>
        )}

        <div className="flex gap-2.5">
        <button
          type="button"
          onClick={props.onPauseToggle}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#FFF1D6]/25 bg-[#15172B]/90 hover:border-[#54D6A5] px-4 py-2 text-xs font-semibold text-[#FFF1D6] focus:outline-none focus:ring-2 focus:ring-[#FFCA58]"
          aria-label={props.paused || !props.playing ? "Resume show" : "Pause show"}
        >
          {props.paused || !props.playing ? (
            <Play className="w-3.5 h-3.5 text-[#54D6A5]" aria-hidden="true" />
          ) : (
            <Pause className="w-3.5 h-3.5 text-[#FFCA58]" aria-hidden="true" />
          )}
          <span>{props.paused || !props.playing ? "Resume" : "Pause"}</span>
        </button>

        <button
          type="button"
          onClick={props.onReplay}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#FFF1D6]/25 bg-[#15172B]/90 hover:border-[#E4414C] px-4 py-2 text-xs font-semibold text-[#FFF1D6] focus:outline-none focus:ring-2 focus:ring-[#FFCA58]"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#E4414C]" aria-hidden="true" />
          <span>Replay</span>
        </button>
        </div>
      </div>
    </div>
  );
}
