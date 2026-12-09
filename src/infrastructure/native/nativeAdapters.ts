import {
  AppLogger,
  ErikaEngine,
  FnAuth,
  MediaProxy,
  PasswordVault,
} from "app-native";
import { DomainError } from "../../domain/errors/domainError";
import type {
  AppLoggerPort,
  AuthSignerPort,
  CredentialVaultPort,
  EmbeddedVideoEnginePort,
  LogLevel,
  MediaProxyPort,
} from "../../domain/services/ports";

export class NativeAuthSigner implements AuthSignerPort {
  buildAuthxHeader(
    path: string,
    queryJson?: string | null,
    bodyJson?: string | null,
  ): string {
    return FnAuth.buildAuthx(path, queryJson ?? null, bodyJson ?? null);
  }

  md5Hex(input: string): string {
    return FnAuth.md5Hex(input);
  }
}

export class NativeCredentialVault implements CredentialVaultPort {
  encryptPassword(plaintext: string): string {
    const encoded = PasswordVault.encrypt(plaintext);
    if (!encoded) {
      throw new DomainError("CRYPTO_ERROR", "密码加密失败");
    }
    return encoded;
  }

  decryptPassword(envelope: string): string {
    const plain = PasswordVault.decrypt(envelope);
    if (plain === null || plain === undefined) {
      throw new DomainError("CRYPTO_ERROR", "保存的密码已失效或损坏");
    }
    return plain;
  }
}

export class NativeMediaProxy implements MediaProxyPort {
  private currentPort = 0;

  configure(baseUrl: string, token: string, cookie: string): void {
    this.currentPort = MediaProxy.configure(baseUrl, token, cookie);
  }

  clear(): void {
    MediaProxy.clear();
  }

  imageUrl(posterPath: string, width = 0): string {
    if (!posterPath || !posterPath.trim()) {
      return "";
    }
    return MediaProxy.imageUrl(posterPath, width);
  }

  mediaUrl(rawPathOrUrl: string): string {
    if (!rawPathOrUrl || !rawPathOrUrl.trim()) {
      return "";
    }
    return MediaProxy.mediaUrl(rawPathOrUrl);
  }

  status(): { running: boolean; port: number } {
    const port = MediaProxy.port() || this.currentPort;
    return { running: port > 0, port };
  }
}

export class NativeEmbeddedVideoEngine implements EmbeddedVideoEnginePort {
  isErikaAvailable(): boolean {
    try {
      return ErikaEngine.available();
    } catch {
      return false;
    }
  }
}

export class NativeAppLogger implements AppLoggerPort {
  init(): string {
    try {
      return AppLogger.init();
    } catch {
      return "";
    }
  }

  logPath(): string {
    try {
      return AppLogger.logPath();
    } catch {
      return "";
    }
  }

  log(level: LogLevel, tag: string, message: string): void {
    try {
      AppLogger.log(level, tag, message);
    } catch {
      // Ignore logger bridge failures.
    }
  }

  tail(maxLines = 120): string {
    try {
      return AppLogger.tail(maxLines);
    } catch {
      return "";
    }
  }
}
