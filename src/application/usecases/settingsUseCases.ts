import type { PlaybackEngineDescriptor } from "../../domain/entities/playback";
import type { AppSettings } from "../../domain/entities/settings";
import type { SettingsRepository } from "../../domain/repositories";
import type { PlayerEngineRegistryPort } from "../../domain/services/ports";

export class SettingsUseCases {
  constructor(
    private readonly settingsRepo: SettingsRepository,
    private readonly engineRegistry: PlayerEngineRegistryPort,
  ) {}

  loadSettings(): Promise<AppSettings> {
    return this.settingsRepo.loadSettings();
  }

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.settingsRepo.loadSettings();
    const next: AppSettings = { ...current, ...patch };
    await this.settingsRepo.saveSettings(next);
    return next;
  }

  listPlayerEngines(mpvPath?: string): readonly PlaybackEngineDescriptor[] {
    return this.engineRegistry.listEngines(mpvPath);
  }
}
