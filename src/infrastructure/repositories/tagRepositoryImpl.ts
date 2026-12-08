import type { GenreTag, LibraryFilterOptions } from "../../domain/entities/media";
import { ok, type Result } from "../../domain/errors/domainError";
import type { TagRepository } from "../../domain/repositories";
import { FN_ENDPOINTS } from "../config/fnApiConstants";
import type { FnHttpClient } from "../network/fnHttpClient";

export class TagRepositoryImpl implements TagRepository {
  private genresCache: readonly GenreTag[] | null = null;

  constructor(private readonly http: FnHttpClient) {}

  async getGenres(language = "zh-CN"): Promise<Result<readonly GenreTag[]>> {
    if (this.genresCache && this.genresCache.length > 0) {
      return ok(this.genresCache);
    }
    const res = await this.http.requestEnvelope<{ id?: number; value?: string }[]>(
      FN_ENDPOINTS.tagGenres,
      { method: "GET", query: { lan: language } },
    );
    if (!res.ok) return res;
    const genres: GenreTag[] = (Array.isArray(res.value) ? res.value : [])
      .map((item) => ({
        id: Number(item.id ?? 0),
        name: String(item.value ?? "").trim(),
      }))
      .filter((item) => item.id > 0 && item.name.length > 0);
    if (genres.length > 0) {
      this.genresCache = genres;
    }
    return ok(genres);
  }

  async getLibraryFilters(params: {
    ancestorGuid?: string;
    isFavorite: boolean;
    type?: string;
  }): Promise<Result<LibraryFilterOptions>> {
    const query: Record<string, string | number> = {
      is_favorite: params.isFavorite ? 1 : 0,
    };
    if (params.ancestorGuid) query.ancestor_guid = params.ancestorGuid;
    if (params.type) query.type = params.type;

    const res = await this.http.requestEnvelope<Record<string, unknown>>(
      FN_ENDPOINTS.tagList,
      { method: "GET", query },
    );
    if (!res.ok) return res;
    const raw = res.value ?? {};
    const toStrings = (v: unknown): string[] =>
      Array.isArray(v) ? v.map((x) => String(x)).filter(Boolean) : [];
    const toNumbers = (v: unknown): number[] =>
      Array.isArray(v) ? v.map((x) => Number(x)).filter((n) => Number.isFinite(n)) : [];

    return ok({
      genres: toNumbers(raw.genres),
      resolutions: toStrings(raw.resolutions),
      colorRanges: toStrings(raw.color_range),
      audioTypes: toStrings(raw.audio_type),
      locates: toStrings(raw.locate),
      decades: toStrings(raw.decades),
    });
  }
}
