import type { AuthSession, LoginHistoryEntry } from "../../domain/entities/auth";
import { DomainError, err, ok, type Result } from "../../domain/errors/domainError";
import type { AuthRepository } from "../../domain/repositories";
import type { KeyValueStorePort } from "../../domain/services/ports";
import { FN_API_CONFIG, FN_ENDPOINTS, STORAGE_KEYS } from "../config/fnApiConstants";
import type { FnHttpClient } from "../network/fnHttpClient";

export class AuthRepositoryImpl implements AuthRepository {
  constructor(
    private readonly http: FnHttpClient,
    private readonly store: KeyValueStorePort,
  ) {}

  async login(params: {
    baseUrl: string;
    username: string;
    password: string;
    isRelay: boolean;
  }): Promise<Result<AuthSession>> {
    const res = await this.http.requestEnvelope<{ token?: string }>(
      FN_ENDPOINTS.login,
      {
        method: "POST",
        baseUrlOverride: params.baseUrl,
        cookieOverride: params.isRelay ? "mode=relay" : undefined,
        body: {
          username: params.username,
          password: params.password,
          app_name: FN_API_CONFIG.appName,
        },
        retries: 0,
      },
    );

    if (!res.ok) {
      return res;
    }

    const token = res.value?.token?.trim();
    if (!token) {
      return err(new DomainError("SERVER_ERROR", "登录失败：服务端未返回令牌"));
    }

    const cookie = params.isRelay
      ? `Trim-MC-token=${token}; mode=relay`
      : `Trim-MC-token=${token}`;

    const session: AuthSession = {
      baseUrl: params.baseUrl,
      token,
      cookie,
      isRelay: params.isRelay,
    };
    this.http.setSession(session);
    return ok(session);
  }

  async loadSession(): Promise<AuthSession | null> {
    const raw = await this.store.getItem(STORAGE_KEYS.authSession);
    if (!raw) {
      return null;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<AuthSession>;
      if (!parsed.baseUrl || !parsed.token) {
        return null;
      }
      const session: AuthSession = {
        baseUrl: parsed.baseUrl,
        token: parsed.token,
        cookie: parsed.cookie || `Trim-MC-token=${parsed.token}`,
        isRelay: Boolean(parsed.isRelay),
      };
      this.http.setSession(session);
      return session;
    } catch {
      return null;
    }
  }

  async saveSession(session: AuthSession): Promise<void> {
    this.http.setSession(session);
    await this.store.setItem(STORAGE_KEYS.authSession, JSON.stringify(session));
  }

  async clearSession(): Promise<void> {
    this.http.setSession(null);
    await this.store.removeItem(STORAGE_KEYS.authSession);
  }

  async loadLoginHistory(): Promise<readonly LoginHistoryEntry[]> {
    const raw = await this.store.getItem(STORAGE_KEYS.loginHistory);
    if (!raw) {
      return [];
    }
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as LoginHistoryEntry[]) : [];
    } catch {
      return [];
    }
  }

  async saveLoginHistory(entries: readonly LoginHistoryEntry[]): Promise<void> {
    await this.store.setItem(STORAGE_KEYS.loginHistory, JSON.stringify(entries));
  }

  async getOrCreateDeviceId(): Promise<string> {
    const existing = await this.store.getItem(STORAGE_KEYS.deviceId);
    if (existing && existing.trim().length > 0) {
      return existing;
    }
    const created = `ds-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    await this.store.setItem(STORAGE_KEYS.deviceId, created);
    return created;
  }
}
