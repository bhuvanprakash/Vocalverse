/** The stage's own canvas, for the reel recorder. Null when the stage is not on screen or has no WebGL. */
let current: HTMLCanvasElement | null = null;
export const stageCanvas = () => (current?.isConnected ? current : null);
export const setStageCanvas = (c: HTMLCanvasElement) => { current = c; };
