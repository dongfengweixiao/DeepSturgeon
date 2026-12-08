import {
  type BrowseQuery,
  type ContinueWatchingItem,
  type EpisodeItem,
  LIBRARY_BROWSE_MEDIA_TYPES,
  type MediaDetail,
  type MediaItem,
  type MediaLibrary,
  mediaTypesForCategory,
  type PagedResult,
  type PersonCredit,
  type PersonDetail,
  type SeasonItem,
  type StreamBundle,
} from "../../domain/entities/media";
import type {
  PlaybackProgressPayload,
  PlayInfoBundle,
  StreamPlaybackInfo,
} from "../../domain/entities/playback";
import { DomainError, err, ok, type Result } from "../../domain/errors/domainError";
import type { MediaRepository } from "../../domain/repositories";
import { FN_API_CONFIG, FN_ENDPOINTS } from "../config/fnApiConstants";
import {
  mapContinueWatching,
  mapEpisodeItem,
  mapMediaDetail,
  mapMediaItem,
  mapMediaLibrary,
  mapPersonCredit,
  mapPersonDetail,
  mapPlayInfoBundle,
  mapSeasonItem,
  mapStreamBundle,
  mapStreamPlaybackInfo,
} from "../mappers/mediaMapper";
import type { FnHttpClient } from "../network/fnHttpClient";

interface CacheItem<T> {
  value: T;
  expiresAt: number;
}

class MemoryTtlCache {
  private readonly store = new Map<string, CacheItem<unknown>>();
  constructor(
    private readonly maxEntries = 64,
    private readonly ttlMs = 3 * 60 * 1000,
  ) {}

  get<T>(key: string): T | null {
    const item = this.store.get(key);
    if (!item) return null;
    if (Date.now() > item.expiresAt) {
      this.store.delete(key);
      return null;
    }
    this.store.delete(key);
    this.store.set(key, item);
    return item.value as T;
  }

  set<T>(key: string, value: T): void {
    this.store.delete(key);
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });
    while (this.store.size > this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      } else {
        break;
      }
    }
  }

  invalidateSuffix(guid: string): void {
    const suffix = `:${guid}`;
    for (const key of Array.from(this.store.keys())) {
      if (key.endsWith(suffix)) {
        this.store.delete(key);
      }
    }
  }
}

export class MediaRepositoryImpl implements MediaRepository {
  private readonly cache = new MemoryTtlCache();

  constructor(private readonly http: FnHttpClient) {}

  async getMediaLibraries(): Promise<Result<readonly MediaLibrary[]>> {
    const res = await this.http.requestEnvelope<Record<string, unknown>[]>(
      FN_ENDPOINTS.mediaDbList,
      { method: "GET" },
    );
    if (!res.ok) return res;
    const list = Array.isArray(res.value) ? res.value : [];
    return ok(list.map(mapMediaLibrary));
  }

  async getMediaSummary(): Promise<Result<Record<string, number>>> {
    const res = await this.http.requestEnvelope<Record<string, unknown>>(
      FN_ENDPOINTS.mediaDbSum,
      { method: "GET" },
    );
    if (!res.ok) return res;
    const out: Record<string, number> = {};
    if (res.value && typeof res.value === "object") {
      for (const [k, v] of Object.entries(res.value)) {
        out[k] = Number(v ?? 0);
      }
    }
    return ok(out);
  }

  async getContinueWatching(): Promise<Result<readonly ContinueWatchingItem[]>> {
    const res = await this.http.requestEnvelope<Record<string, unknown>[]>(
      FN_ENDPOINTS.playList,
      { method: "GET" },
    );
    if (!res.ok) return res;
    const list = Array.isArray(res.value) ? res.value : [];
    return ok(list.map(mapContinueWatching));
  }

  async browseItems(query: BrowseQuery): Promise<Result<PagedResult<MediaItem>>> {
    const endpoint = query.favoriteOnly
      ? FN_ENDPOINTS.favoriteList
      : FN_ENDPOINTS.itemList;
    const types = query.ancestorGuid
      ? LIBRARY_BROWSE_MEDIA_TYPES
      : mediaTypesForCategory(query.category);

    const tags: Record<string, unknown> = {
      type: [...types],
    };
    if (query.genreId !== undefined) tags.genres = query.genreId;
    if (query.resolution) tags.resolution = query.resolution;
    if (query.colorRange) tags.color_range = query.colorRange;
    if (query.decade) tags.decade = query.decade;
    if (query.watched) tags.watched = query.watched;

    const body: Record<string, unknown> = {
      exclude_grouped_video: 1,
      sort_type: query.sortType,
      sort_column: query.sortColumn,
      page_size: query.pageSize,
      page: query.page,
      tags,
    };
    if (query.ancestorGuid) {
      body.ancestor_guid = query.ancestorGuid;
    }

    const res = await this.http.requestEnvelope<{
      list?: Record<string, unknown>[];
      total?: number;
      mdb_name?: string;
    }>(endpoint, { method: "POST", body });

    if (!res.ok) return res;
    const data = res.value ?? {};
    const items = Array.isArray(data.list) ? data.list.map(mapMediaItem) : [];
    return ok({
      items,
      total: Number(data.total ?? items.length),
      libraryName: typeof data.mdb_name === "string" ? data.mdb_name : undefined,
    });
  }

  async searchItems(keyword: string): Promise<Result<readonly MediaItem[]>> {
    const res = await this.http.requestEnvelope<Record<string, unknown>[]>(
      FN_ENDPOINTS.searchList,
      { method: "GET", query: { q: keyword } },
    );
    if (!res.ok) return res;
    const list = Array.isArray(res.value) ? res.value : [];
    return ok(list.map(mapMediaItem));
  }

  async getItemDetail(guid: string): Promise<Result<MediaDetail>> {
    const cacheKey = `detail:${guid}`;
    const cached = this.cache.get<MediaDetail>(cacheKey);
    if (cached) return ok(cached);

    const res = await this.http.requestEnvelope<Record<string, unknown>>(
      FN_ENDPOINTS.itemByGuid(guid),
      { method: "GET" },
    );
    if (!res.ok) return res;
    if (!res.value) {
      return err(new DomainError("NOT_FOUND", "未找到该影视条目"));
    }
    const detail = mapMediaDetail(res.value);
    this.cache.set(cacheKey, detail);
    return ok(detail);
  }

  async getStreamList(guid: string): Promise<Result<StreamBundle | null>> {
    const cacheKey = `streamList:${guid}`;
    const cached = this.cache.get<StreamBundle | null>(cacheKey);
    if (cached !== null) return ok(cached);

    const res = await this.http.requestEnvelope<Record<string, unknown> | null>(
      FN_ENDPOINTS.streamListByGuid(guid),
      { method: "GET" },
    );
    if (!res.ok) return res;
    const bundle = res.value ? mapStreamBundle(res.value) : null;
    this.cache.set(cacheKey, bundle);
    return ok(bundle);
  }

  async getSeasons(tvGuid: string): Promise<Result<readonly SeasonItem[]>> {
    const cacheKey = `seasons:${tvGuid}`;
    const cached = this.cache.get<readonly SeasonItem[]>(cacheKey);
    if (cached) return ok(cached);

    const res = await this.http.requestEnvelope<Record<string, unknown>[]>(
      FN_ENDPOINTS.seasonListByGuid(tvGuid),
      { method: "GET" },
    );
    if (!res.ok) return res;
    const seasons = (Array.isArray(res.value) ? res.value : []).map(mapSeasonItem);
    this.cache.set(cacheKey, seasons);
    return ok(seasons);
  }

  async getEpisodes(seasonGuid: string): Promise<Result<readonly EpisodeItem[]>> {
    const cacheKey = `episodes:${seasonGuid}`;
    const cached = this.cache.get<readonly EpisodeItem[]>(cacheKey);
    if (cached) return ok(cached);

    const res = await this.http.requestEnvelope<Record<string, unknown>[]>(
      FN_ENDPOINTS.episodeListByGuid(seasonGuid),
      { method: "GET" },
    );
    if (!res.ok) return res;
    const episodes = (Array.isArray(res.value) ? res.value : []).map(mapEpisodeItem);
    this.cache.set(cacheKey, episodes);
    return ok(episodes);
  }

  async getPersonList(itemGuid: string): Promise<Result<readonly PersonCredit[]>> {
    const cacheKey = `cast:${itemGuid}`;
    const cached = this.cache.get<readonly PersonCredit[]>(cacheKey);
    if (cached) return ok(cached);

    const res = await this.http.requestEnvelope<{ list?: Record<string, unknown>[] }>(
      FN_ENDPOINTS.personListByGuid(itemGuid),
      { method: "POST", body: {} },
    );
    if (!res.ok) return res;
    const list = Array.isArray(res.value?.list) ? res.value.list : [];
    const credits = list.map(mapPersonCredit);
    this.cache.set(cacheKey, credits);
    return ok(credits);
  }

  async getPersonDetail(personGuid: string): Promise<Result<PersonDetail>> {
    const cacheKey = `person:${personGuid}`;
    const cached = this.cache.get<PersonDetail>(cacheKey);
    if (cached) return ok(cached);

    const res = await this.http.requestEnvelope<Record<string, unknown>>(
      FN_ENDPOINTS.personByGuid(personGuid),
      { method: "GET" },
    );
    if (!res.ok) return res;
    if (!res.value) {
      return err(new DomainError("NOT_FOUND", "未找到演职员信息"));
    }
    const person = mapPersonDetail(res.value);
    this.cache.set(cacheKey, person);
    return ok(person);
  }

  async getPersonWorks(
    personGuid: string,
    job: string,
  ): Promise<Result<readonly MediaItem[]>> {
    const res = await this.http.requestEnvelope<{ list?: Record<string, unknown>[] }>(
      FN_ENDPOINTS.personItemList,
      {
        method: "POST",
        body: {
          person_guid: personGuid,
          page: 1,
          page_size: 100,
          job,
          sort_column: "update_time",
          sort_type: "desc",
        },
      },
    );
    if (!res.ok) return res;
    const list = Array.isArray(res.value?.list) ? res.value.list : [];
    return ok(list.map(mapMediaItem));
  }

  async setFavorite(guid: string, favorite: boolean): Promise<Result<boolean>> {
    const res = await this.http.requestEnvelope<unknown>(FN_ENDPOINTS.favorite, {
      method: favorite ? "PUT" : "DELETE",
      body: { item_guid: guid },
    });
    if (!res.ok) return res;
    this.cache.invalidateSuffix(guid);
    return ok(favorite);
  }

  async setWatched(guid: string, watched: boolean): Promise<Result<boolean>> {
    const res = await this.http.requestEnvelope<unknown>(FN_ENDPOINTS.watched, {
      method: watched ? "POST" : "DELETE",
      body: { item_guid: guid },
    });
    if (!res.ok) return res;
    this.cache.invalidateSuffix(guid);
    return ok(watched);
  }

  async getPlayInfo(
    itemGuid: string,
    mediaGuid?: string,
  ): Promise<Result<PlayInfoBundle>> {
    const body: Record<string, unknown> = { item_guid: itemGuid };
    if (mediaGuid) body.media_guid = mediaGuid;
    const res = await this.http.requestEnvelope<Record<string, unknown>>(
      FN_ENDPOINTS.playInfo,
      { method: "POST", body, timeoutMs: 15000 },
    );
    if (!res.ok) return res;
    if (!res.value) {
      return err(DomainError.playback("未获取到播放信息"));
    }
    return ok(mapPlayInfoBundle(res.value));
  }

  async getStreamPlaybackInfo(
    mediaGuid: string,
    ipHash: string,
  ): Promise<Result<StreamPlaybackInfo>> {
    const res = await this.http.requestEnvelope<Record<string, unknown>>(
      FN_ENDPOINTS.stream,
      {
        method: "POST",
        body: {
          media_guid: mediaGuid,
          ip: ipHash,
          level: 1,
          header: { "User-Agent": [FN_API_CONFIG.userAgent] },
        },
        timeoutMs: 15000,
      },
    );
    if (!res.ok) return res;
    if (!res.value || !res.value.video_stream || !res.value.file_stream) {
      return err(DomainError.playback("未获取到音视频流信息"));
    }
    return ok(mapStreamPlaybackInfo(res.value));
  }

  async requestTranscodePlayLink(params: {
    mediaGuid: string;
    videoGuid: string;
    videoEncoder: string;
    resolution: string;
    bitrate: number;
    startTimestamp: number;
    audioGuid: string;
    subtitleGuid?: string;
    forcedSdr: boolean;
  }): Promise<Result<string>> {
    const res = await this.http.requestEnvelope<{ play_link?: string }>(
      FN_ENDPOINTS.playPlay,
      {
        method: "POST",
        body: {
          media_guid: params.mediaGuid,
          video_guid: params.videoGuid,
          video_encoder: params.videoEncoder,
          resolution: params.resolution,
          bitrate: params.bitrate,
          startTimestamp: params.startTimestamp,
          audio_encoder: "aac",
          audio_guid: params.audioGuid,
          subtitle_guid: params.subtitleGuid ?? "",
          channels: 2,
          forced_sdr: params.forcedSdr ? 1 : 0,
        },
        timeoutMs: 15000,
      },
    );
    if (!res.ok) return res;
    const playLink = res.value?.play_link?.trim();
    if (!playLink) {
      return err(DomainError.playback("服务端未返回有效播放地址"));
    }
    return ok(playLink);
  }

  async reportPlaybackProgress(
    payload: PlaybackProgressPayload,
  ): Promise<Result<boolean>> {
    const res = await this.http.requestEnvelope<unknown>(FN_ENDPOINTS.playRecord, {
      method: "POST",
      body: {
        item_guid: payload.itemGuid,
        media_guid: payload.mediaGuid,
        video_guid: payload.videoGuid,
        audio_guid: payload.audioGuid,
        subtitle_guid: payload.subtitleGuid ?? "",
        resolution: payload.resolution,
        bitrate: payload.bitrate,
        ts: payload.positionSeconds,
        duration: payload.durationSeconds,
        play_link: payload.playLink ?? "",
        device_id: payload.deviceId,
        direct_link_audio_index: -1,
        lan: "zh-CN",
        device_name: payload.deviceName,
      },
      retries: 0,
    });
    if (!res.ok) return res;
    return ok(true);
  }

  async quitTranscodeSession(playLink: string): Promise<Result<boolean>> {
    const res = await this.http.requestEnvelope<unknown>(FN_ENDPOINTS.mediaP, {
      method: "POST",
      body: {
        req: "quit",
        playLink,
      },
      retries: 0,
    });
    if (!res.ok) return res;
    return ok(true);
  }
}
