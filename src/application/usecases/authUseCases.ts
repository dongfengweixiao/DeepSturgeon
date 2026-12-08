import type {
  AuthSession,
  LoginCredentials,
  LoginHistoryEntry,
  UserProfile,
} from "../../domain/entities/auth";
import { DomainError, err, ok, type Result } from "../../domain/errors/domainError";
import type { AuthRepository, UserRepository } from "../../domain/repositories";
import type { CredentialVaultPort, MediaProxyPort } from "../../domain/services/ports";

export function normalizeBaseUrl(credentials: Pick<LoginCredentials, "mode" | "host" | "port" | "fnId" | "isHttps">): {
  baseUrl: string;
  isRelay: boolean;
} {
  if (credentials.mode === "fnid") {
    const raw = credentials.fnId.trim();
    if (!raw) {
      throw DomainError.validation("请输入 FN ID 或飞牛中继地址");
    }
    let baseUrl: string;
    if (raw.startsWith("http://") || raw.startsWith("https://")) {
      baseUrl = raw.replace(/\/+$/, "");
    } else if (raw.includes(".")) {
      baseUrl = `https://${raw.replace(/\/+$/, "")}`;
    } else {
      baseUrl = `https://5ddd.com/${raw}`;
    }
    return { baseUrl, isRelay: true };
  }

  const rawHost = credentials.host.trim();
  if (!rawHost) {
    throw DomainError.validation("请输入服务器地址");
  }

  let baseUrl: string;
  if (rawHost.startsWith("http://") || rawHost.startsWith("https://")) {
    baseUrl = rawHost.replace(/\/+$/, "");
  } else {
    const scheme = credentials.isHttps ? "https" : "http";
    const cleanHost = rawHost.replace(/\/+$/, "");
    const hasPort = /:\d+$/.test(cleanHost);
    baseUrl =
      hasPort || !credentials.port || credentials.port <= 0
        ? `${scheme}://${cleanHost}`
        : `${scheme}://${cleanHost}:${credentials.port}`;
  }

  const lower = baseUrl.toLowerCase();
  const isRelay = lower.includes("5ddd.com") || lower.includes("fnos.net");
  return { baseUrl, isRelay };
}

function historyIdentity(entry: Pick<LoginHistoryEntry, "mode" | "host" | "port" | "fnId" | "isHttps" | "username">): string {
  return entry.mode === "fnid"
    ? `fnid:${entry.fnId.trim().toLowerCase()}:${entry.username.trim()}`
    : `nas:${entry.isHttps ? "https" : "http"}:${entry.host.trim().toLowerCase()}:${entry.port}:${entry.username.trim()}`;
}

export class AuthUseCases {
  constructor(
    private readonly authRepo: AuthRepository,
    private readonly userRepo: UserRepository,
    private readonly vault: CredentialVaultPort,
    private readonly proxy: MediaProxyPort,
  ) {}

  async login(credentials: LoginCredentials): Promise<Result<{ session: AuthSession; user: UserProfile | null }>> {
    const username = credentials.username.trim();
    if (!username) {
      return err(DomainError.validation("请输入用户名"));
    }
    if (!credentials.password) {
      return err(DomainError.validation("请输入密码"));
    }

    let resolved: { baseUrl: string; isRelay: boolean };
    try {
      resolved = normalizeBaseUrl(credentials);
    } catch (e) {
      return err(DomainError.fromUnknown(e));
    }

    const loginRes = await this.authRepo.login({
      baseUrl: resolved.baseUrl,
      username,
      password: credentials.password,
      isRelay: resolved.isRelay,
    });
    if (!loginRes.ok) {
      return loginRes;
    }

    const session = loginRes.value;
    await this.authRepo.saveSession(session);
    this.proxy.configure(session.baseUrl, session.token, session.cookie);

    let encryptedPassword: string | undefined;
    if (credentials.rememberPassword) {
      try {
        encryptedPassword = this.vault.encryptPassword(credentials.password);
      } catch {
        encryptedPassword = undefined;
      }
    }

    const entry: LoginHistoryEntry = {
      id: historyIdentity({
        mode: credentials.mode,
        host: credentials.host,
        port: credentials.port,
        fnId: credentials.fnId,
        isHttps: credentials.isHttps,
        username,
      }),
      mode: credentials.mode,
      host: credentials.host.trim(),
      port: credentials.port,
      fnId: credentials.fnId.trim(),
      isHttps: credentials.isHttps,
      username,
      encryptedPassword,
      rememberPassword: Boolean(credentials.rememberPassword && encryptedPassword),
      lastLoginAt: Date.now(),
    };

    const existing = await this.authRepo.loadLoginHistory();
    const merged = [entry, ...existing.filter((item) => item.id !== entry.id)].slice(0, 12);
    await this.authRepo.saveLoginHistory(merged);

    const profileRes = await this.userRepo.getUserProfile();
    return ok({
      session,
      user: profileRes.ok ? profileRes.value : null,
    });
  }

  async restoreSession(): Promise<{ session: AuthSession | null; user: UserProfile | null }> {
    const session = await this.authRepo.loadSession();
    if (!session) {
      this.proxy.clear();
      return { session: null, user: null };
    }
    this.proxy.configure(session.baseUrl, session.token, session.cookie);
    const profileRes = await this.userRepo.getUserProfile();
    if (!profileRes.ok && profileRes.error.code === "UNAUTHORIZED") {
      await this.authRepo.clearSession();
      this.proxy.clear();
      return { session: null, user: null };
    }
    return {
      session,
      user: profileRes.ok ? profileRes.value : null,
    };
  }

  async logout(): Promise<void> {
    try {
      await this.userRepo.logoutRemote();
    } catch {
      // Best-effort remote logout; local cleanup must always succeed.
    }
    await this.authRepo.clearSession();
    this.proxy.clear();
  }

  async getLoginHistory(): Promise<readonly LoginHistoryEntry[]> {
    return this.authRepo.loadLoginHistory();
  }

  async deleteHistoryEntry(id: string): Promise<readonly LoginHistoryEntry[]> {
    const current = await this.authRepo.loadLoginHistory();
    const next = current.filter((item) => item.id !== id);
    await this.authRepo.saveLoginHistory(next);
    return next;
  }

  async decryptHistoryPassword(entry: LoginHistoryEntry): Promise<string | null> {
    if (!entry.rememberPassword || !entry.encryptedPassword) {
      return null;
    }
    try {
      return this.vault.decryptPassword(entry.encryptedPassword);
    } catch {
      // Mirrors FlyNarwhal security policy: tampered/invalid ciphertext clears saved password.
      const current = await this.authRepo.loadLoginHistory();
      const cleaned = current.map((item) =>
        item.id === entry.id
          ? { ...item, encryptedPassword: undefined, rememberPassword: false }
          : item,
      );
      await this.authRepo.saveLoginHistory(cleaned);
      return null;
    }
  }
}
