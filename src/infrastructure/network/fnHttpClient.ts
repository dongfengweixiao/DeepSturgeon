import type { AuthSession } from "../../domain/entities/auth";
import { DomainError, err, ok, type Result } from "../../domain/errors/domainError";
import type { AuthSignerPort } from "../../domain/services/ports";
import { FN_API_CONFIG } from "../config/fnApiConstants";

export interface FnEnvelope<T> {
  code?: number;
  msg?: string;
  data?: T;
}

export interface HttpRequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  baseUrlOverride?: string;
  cookieOverride?: string;
  query?: Record<string, string | number | boolean | null | undefined>;
  body?: Record<string, unknown>;
  timeoutMs?: number;
  retries?: number;
}

export class FnHttpClient {
  private session: AuthSession | null = null;

  constructor(private readonly signer: AuthSignerPort) {}

  setSession(session: AuthSession | null): void {
    this.session = session;
  }

  getSession(): AuthSession | null {
    return this.session;
  }

  async requestJson<T>(
    path: string,
    options: HttpRequestOptions = {},
  ): Promise<Result<T>> {
    const method = options.method ?? "GET";
    const baseUrl = (options.baseUrlOverride ?? this.session?.baseUrl ?? "").replace(
      /\/+$/,
      "",
    );
    if (!baseUrl) {
      return err(DomainError.unauthorized("未配置服务器地址，请先登录"));
    }

    const cleanPath = path.startsWith("/") ? path : `/${path}`;
    const filteredQuery: Record<string, string> = {};
    if (options.query) {
      for (const [k, v] of Object.entries(options.query)) {
        if (v !== undefined && v !== null) {
          filteredQuery[k] = String(v);
        }
      }
    }

    const queryEntries = Object.entries(filteredQuery);
    const queryString =
      queryEntries.length > 0
        ? "?" +
          queryEntries
            .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
            .join("&")
        : "";
    const url = `${baseUrl}${cleanPath}${queryString}`;

    const bodyJson = options.body ? JSON.stringify(options.body) : null;
    const queryJson =
      queryEntries.length > 0 ? JSON.stringify(filteredQuery) : null;

    const authx = this.signer.buildAuthxHeader(cleanPath, queryJson, bodyJson);

    const headers: Record<string, string> = {
      Accept: "application/json",
      "User-Agent": FN_API_CONFIG.userAgent,
      "x-trim-client": FN_API_CONFIG.trimClient,
      "x-trim-client-version": FN_API_CONFIG.trimClientVersion,
      Authx: authx,
    };

    if (bodyJson !== null) {
      headers["Content-Type"] = "application/json";
    }
    if (this.session?.token) {
      headers["Authorization"] = this.session.token;
    }
    const cookie = options.cookieOverride ?? this.session?.cookie;
    if (cookie) {
      headers["Cookie"] = cookie;
    }

    const maxAttempts = Math.max(
      1,
      (options.retries ?? (method === "GET" ? FN_API_CONFIG.maxRetries : 0)) + 1,
    );
    const timeoutMs = options.timeoutMs ?? FN_API_CONFIG.defaultTimeoutMs;

    let lastError: DomainError = DomainError.network("网络请求失败");
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(url, {
          method,
          headers,
          body: bodyJson ?? undefined,
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (response.status === 401) {
          return err(DomainError.unauthorized("会话已过期，请重新登录"));
        }
        if (response.status === 403) {
          return err(new DomainError("FORBIDDEN", "没有访问权限", { statusCode: 403 }));
        }
        if (response.status === 404) {
          return err(new DomainError("NOT_FOUND", "请求的资源不存在", { statusCode: 404 }));
        }
        if (response.status >= 500) {
          lastError = new DomainError(
            "SERVER_ERROR",
            `服务器返回异常 (${response.status})`,
            { statusCode: response.status },
          );
          if (attempt < maxAttempts) {
            await delay(250 * attempt);
            continue;
          }
          return err(lastError);
        }

        const text = await response.text();
        if (!text.trim()) {
          return ok(undefined as T);
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        } catch (parseErr) {
          return err(
            new DomainError("SERVER_ERROR", "服务端响应格式解析失败", {
              cause: parseErr,
            }),
          );
        }
        return ok(parsed as T);
      } catch (e) {
        clearTimeout(timer);
        const msg =
          e instanceof Error && e.name === "AbortError"
            ? "请求超时，请检查服务器连通性"
            : e instanceof Error
              ? e.message
              : "网络连接失败";
        lastError = DomainError.network(msg, e);
        if (attempt < maxAttempts) {
          await delay(250 * attempt);
          continue;
        }
      }
    }

    return err(lastError);
  }

  async requestEnvelope<T>(
    path: string,
    options: HttpRequestOptions = {},
  ): Promise<Result<T>> {
    const raw = await this.requestJson<FnEnvelope<T>>(path, options);
    if (!raw.ok) {
      return raw;
    }
    const env = raw.value;
    if (env && typeof env === "object" && "code" in env) {
      const code = Number(env.code ?? 0);
      if (code !== 0) {
        if (code === 401) {
          return err(DomainError.unauthorized(env.msg || "登录已失效"));
        }
        return err(
          new DomainError("SERVER_ERROR", env.msg || `服务返回错误码 ${code}`, {
            statusCode: code,
          }),
        );
      }
      return ok(env.data as T);
    }
    return ok(env as unknown as T);
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
