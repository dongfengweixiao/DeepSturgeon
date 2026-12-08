import { type AppSettings, DEFAULT_APP_SETTINGS } from "../../domain/entities/settings";
import type { SettingsRepository } from "../../domain/repositories";
import type { KeyValueStorePort } from "../../domain/services/ports";
import { STORAGE_KEYS } from "../config/fnApiConstants";

export class SettingsRepositoryImpl implements SettingsRepository {
  constructor(private readonly store: KeyValueStorePort) {}

  async loadSettings(): Promise<AppSettings> {
    const raw = await this.store.getItem(STORAGE_KEYS.settings);
    if (!raw) {
      return DEFAULT_APP_SETTINGS;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        themeMode:
          parsed.themeMode === "light" ||
          parsed.themeMode === "dark" ||
          parsed.themeMode === "system"
            ? parsed.themeMode
            : DEFAULT_APP_SETTINGS.themeMode,
        preferredEngine:
          parsed.preferredEngine === "erika-native" ||
          parsed.preferredEngine === "native-video" ||
          parsed.preferredEngine === "external-mpv"
            ? parsed.preferredEngine
            : DEFAULT_APP_SETTINGS.preferredEngine,
        preferDirectLink:
          typeof parsed.preferDirectLink === "boolean"
            ? parsed.preferDirectLink
            : DEFAULT_APP_SETTINGS.preferDirectLink,
        forceH264: Boolean(parsed.forceH264),
        forceSdr: Boolean(parsed.forceSdr),
        autoPlayNextEpisode:
          typeof parsed.autoPlayNextEpisode === "boolean"
            ? parsed.autoPlayNextEpisode
            : DEFAULT_APP_SETTINGS.autoPlayNextEpisode,
        defaultPlaybackRate:
          typeof parsed.defaultPlaybackRate === "number" &&
          parsed.defaultPlaybackRate >= 0.5 &&
          parsed.defaultPlaybackRate <= 2.0
            ? parsed.defaultPlaybackRate
            : DEFAULT_APP_SETTINGS.defaultPlaybackRate,
        mpvPath:
          typeof parsed.mpvPath === "string" && parsed.mpvPath.trim()
            ? parsed.mpvPath.trim()
            : DEFAULT_APP_SETTINGS.mpvPath,
      };
    } catch {
      return DEFAULT_APP_SETTINGS;
    }
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    await this.store.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  }
}
