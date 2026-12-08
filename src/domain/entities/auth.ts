export interface AuthSession {
  readonly baseUrl: string;
  readonly token: string;
  readonly cookie: string;
  readonly isRelay: boolean;
}

export interface UserProfile {
  readonly guid: string;
  readonly username: string;
  readonly isAdmin: boolean;
}

export type LoginMode = "nas" | "fnid";

export interface LoginCredentials {
  readonly mode: LoginMode;
  readonly host: string;
  readonly port: number;
  readonly fnId: string;
  readonly isHttps: boolean;
  readonly username: string;
  readonly password: string;
  readonly rememberPassword: boolean;
}

export interface LoginHistoryEntry {
  readonly id: string;
  readonly mode: LoginMode;
  readonly host: string;
  readonly port: number;
  readonly fnId: string;
  readonly isHttps: boolean;
  readonly username: string;
  readonly encryptedPassword?: string;
  readonly rememberPassword: boolean;
  readonly lastLoginAt: number;
}
