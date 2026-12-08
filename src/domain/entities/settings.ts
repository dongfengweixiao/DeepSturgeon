import type { PlaybackEngineId } from "./playback";

export type ThemeMode = "dark" | "light" | "system";

export interface AppSettings {
  readonly themeMode: ThemeMode;
  readonly preferredEngine: PlaybackEngineId;
  readonly preferDirectLink: boolean;
  readonly forceH264: boolean;
  readonly forceSdr: boolean;
  readonly autoPlayNextEpisode: boolean;
  readonly defaultPlaybackRate: number;
  readonly mpvPath: string;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  themeMode: "dark",
  preferredEngine: "native-video",
  preferDirectLink: true,
  forceH264: false,
  forceSdr: false,
  autoPlayNextEpisode: true,
  defaultPlaybackRate: 1.0,
  mpvPath: "mpv",
};
