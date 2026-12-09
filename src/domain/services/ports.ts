export interface AuthSignerPort {
  buildAuthxHeader(
    path: string,
    queryJson?: string | null,
    bodyJson?: string | null,
  ): string;
  md5Hex(input: string): string;
}

export interface CredentialVaultPort {
  encryptPassword(plaintext: string): string;
  decryptPassword(envelope: string): string;
}

export interface MediaProxyPort {
  configure(baseUrl: string, token: string, cookie: string): void;
  clear(): void;
  imageUrl(posterPath: string, width?: number): string;
  mediaUrl(rawPathOrUrl: string): string;
  status(): { running: boolean; port: number };
}

export interface EmbeddedVideoEnginePort {
  isErikaAvailable(): boolean;
}

export type LogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR";

export interface AppLoggerPort {
  init(): string;
  logPath(): string;
  log(level: LogLevel, tag: string, message: string): void;
  tail(maxLines?: number): string;
}

export interface KeyValueStorePort {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}
