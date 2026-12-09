export type ThemeMode = "dark" | "light" | "system";

export interface AppSettings {
  readonly themeMode: ThemeMode;
  readonly preferDirectLink: boolean;
  readonly forceH264: boolean;
  readonly forceSdr: boolean;
  readonly autoPlayNextEpisode: boolean;
  readonly defaultPlaybackRate: number;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  themeMode: "dark",
  preferDirectLink: true,
  forceH264: false,
  forceSdr: false,
  autoPlayNextEpisode: true,
  defaultPlaybackRate: 1.0,
};
