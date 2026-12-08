export type DomainErrorCode =
  | "NETWORK_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "SERVER_ERROR"
  | "VALIDATION_ERROR"
  | "CRYPTO_ERROR"
  | "PLAYBACK_ERROR"
  | "STORAGE_ERROR"
  | "UNKNOWN";

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly statusCode?: number;
  readonly cause?: unknown;

  constructor(
    code: DomainErrorCode,
    message: string,
    options?: { statusCode?: number; cause?: unknown },
  ) {
    super(message);
    this.name = "DomainError";
    this.code = code;
    this.statusCode = options?.statusCode;
    this.cause = options?.cause;
  }

  static network(message: string, cause?: unknown): DomainError {
    return new DomainError("NETWORK_ERROR", message, { cause });
  }

  static unauthorized(message = "登录已失效，请重新登录"): DomainError {
    return new DomainError("UNAUTHORIZED", message, { statusCode: 401 });
  }

  static validation(message: string): DomainError {
    return new DomainError("VALIDATION_ERROR", message);
  }

  static playback(message: string, cause?: unknown): DomainError {
    return new DomainError("PLAYBACK_ERROR", message, { cause });
  }

  static fromUnknown(error: unknown, fallback = "操作失败"): DomainError {
    if (error instanceof DomainError) {
      return error;
    }
    if (error instanceof Error) {
      return new DomainError("UNKNOWN", error.message || fallback, { cause: error });
    }
    return new DomainError("UNKNOWN", typeof error === "string" ? error : fallback, {
      cause: error,
    });
  }
}

export type Result<T, E = DomainError> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E = DomainError>(error: E): Result<never, E> {
  return { ok: false, error };
}

export function unwrapOr<T>(result: Result<T>, fallback: T): T {
  return result.ok ? result.value : fallback;
}
