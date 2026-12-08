import type { UserProfile } from "../../domain/entities/auth";
import { ok, type Result } from "../../domain/errors/domainError";
import type { UserRepository } from "../../domain/repositories";
import { FN_ENDPOINTS } from "../config/fnApiConstants";
import type { FnHttpClient } from "../network/fnHttpClient";

export class UserRepositoryImpl implements UserRepository {
  constructor(private readonly http: FnHttpClient) {}

  async getUserProfile(): Promise<Result<UserProfile>> {
    const res = await this.http.requestEnvelope<Record<string, unknown>>(
      FN_ENDPOINTS.userInfo,
      { method: "GET" },
    );
    if (!res.ok) {
      return res;
    }
    const raw = res.value ?? {};
    const isAdminRaw = raw.is_admin;
    const isAdmin =
      isAdminRaw === 1 ||
      isAdminRaw === true ||
      String(isAdminRaw ?? "0") === "1";

    return ok({
      guid: String(raw.guid ?? ""),
      username: String(raw.username ?? "飞牛用户"),
      isAdmin,
    });
  }

  async logoutRemote(): Promise<Result<boolean>> {
    const res = await this.http.requestEnvelope<unknown>(
      FN_ENDPOINTS.userLogout,
      { method: "POST", retries: 0 },
    );
    if (!res.ok) {
      return res;
    }
    return ok(true);
  }
}
