import type { VideoEngine } from "./engine";
import { nativeVideoEngine } from "./nativeVideoEngine";

let current: VideoEngine = nativeVideoEngine;

export const getVideoEngine = (): VideoEngine => current;
export const setVideoEngine = (engine: VideoEngine): void => {
  current = engine;
};
