import type { PlaybackEngineDescriptor, PlaybackEngineId } from "../entities/playback";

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

export interface ExternalLaunchRequest {
  readonly url: string;
  readonly title: string;
  readonly startSeconds: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly binaryPath?: string;
}

export interface ExternalLaunchResult {
  readonly launched: boolean;
  readonly pid?: number;
  readonly message: string;
}

export interface ExternalPlayerPort {
  detectMpv(binaryPath?: string): { available: boolean; version: string };
  launchMpv(request: ExternalLaunchRequest): ExternalLaunchResult;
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

export interface PlayerEngineRegistryPort {
  listEngines(mpvPath?: string): readonly PlaybackEngineDescriptor[];
  getEngine(id: PlaybackEngineId, mpvPath?: string): PlaybackEngineDescriptor;
}

export interface KeyValueStorePort {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}
