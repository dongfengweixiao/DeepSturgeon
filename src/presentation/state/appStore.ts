import { context, setColorScheme, signal } from "nsh";
import type { AppContainer } from "../../application/container";
import type { AuthSession, UserProfile } from "../../domain/entities/auth";
import type { GenreTag, MediaLibrary } from "../../domain/entities/media";
import { type AppSettings, DEFAULT_APP_SETTINGS } from "../../domain/entities/settings";
import { AppRouter } from "../router/appRouter";

export interface ToastMessage {
  readonly id: number;
  readonly text: string;
  readonly kind: "info" | "success" | "error";
}

export class AppStore {
  readonly router = new AppRouter();
  readonly booted = signal<boolean>(false);
  readonly session = signal<AuthSession | null>(null);
  readonly user = signal<UserProfile | null>(null);
  readonly libraries = signal<readonly MediaLibrary[]>([]);
  readonly genres = signal<readonly GenreTag[]>([]);
  readonly settings = signal<AppSettings>(DEFAULT_APP_SETTINGS);
  readonly toast = signal<ToastMessage | null>(null);

  private toastCounter = 0;
  private toastTimer: number | undefined;

  constructor(readonly container: AppContainer) {}

  async bootstrap(): Promise<void> {
    const loadedSettings = await this.container.settings.loadSettings();
    this.settings.set(loadedSettings);
    this.applyThemeMode(loadedSettings.themeMode);

    const restored = await this.container.auth.restoreSession();
    if (restored.session) {
      this.session.set(restored.session);
      this.user.set(restored.user);
      this.router.reset({ name: "home" });
      void this.refreshSharedMetadata();
    } else {
      this.router.reset({ name: "login" });
    }
    this.booted.set(true);
  }

  async refreshSharedMetadata(): Promise<void> {
    const [libsRes, genresRes] = await Promise.all([
      this.container.home.loadDashboard(),
      this.container.library.getGenres(),
    ]);
    if (libsRes.ok) {
      this.libraries.set(libsRes.value.libraries);
    }
    if (genresRes.ok) {
      this.genres.set(genresRes.value);
    }
  }

  setAuthenticated(session: AuthSession, user: UserProfile | null): void {
    this.session.set(session);
    this.user.set(user);
    this.router.reset({ name: "home" });
    void this.refreshSharedMetadata();
  }

  async logout(): Promise<void> {
    await this.container.auth.logout();
    this.session.set(null);
    this.user.set(null);
    this.libraries.set([]);
    this.router.reset({ name: "login" });
    this.notify("已安全退出登录", "info");
  }

  async updateSettings(patch: Partial<AppSettings>): Promise<void> {
    const next = await this.container.settings.updateSettings(patch);
    this.settings.set(next);
    if (patch.themeMode !== undefined) {
      this.applyThemeMode(next.themeMode);
    }
  }

  applyThemeMode(mode: AppSettings["themeMode"]): void {
    try {
      setColorScheme(mode);
    } catch {
      // Ignore in non-supporting environments.
    }
  }

  imageUrl(posterPath?: string | null, width = 360): string {
    if (!posterPath) return "";
    return this.container.proxy.imageUrl(posterPath, width);
  }

  genreName(id: number): string {
    const found = this.genres().find((g) => g.id === id);
    return found ? found.name : `#${id}`;
  }

  notify(text: string, kind: ToastMessage["kind"] = "info"): void {
    if (this.toastTimer !== undefined) {
      clearTimeout(this.toastTimer);
    }
    const id = ++this.toastCounter;
    this.toast.set({ id, text, kind });
    this.toastTimer = setTimeout(() => {
      if (this.toast()?.id === id) {
        this.toast.set(null);
      }
    }, 3200);
  }
}

export const AppStoreContext = context<AppStore>(null as unknown as AppStore);
