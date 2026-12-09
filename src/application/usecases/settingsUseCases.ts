import type { AppSettings } from "../../domain/entities/settings";
import type { SettingsRepository } from "../../domain/repositories";

export class SettingsUseCases {
  constructor(private readonly settingsRepo: SettingsRepository) {}

  loadSettings(): Promise<AppSettings> {
    return this.settingsRepo.loadSettings();
  }

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.settingsRepo.loadSettings();
    const next: AppSettings = { ...current, ...patch };
    await this.settingsRepo.saveSettings(next);
    return next;
  }
}
