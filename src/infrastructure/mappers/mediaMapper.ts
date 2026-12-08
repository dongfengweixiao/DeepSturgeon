import {
  type AudioTrack,
  type ContinueWatchingItem,
  type EpisodeItem,
  type FileSummary,
  type MediaDetail,
  type MediaItem,
  type MediaLibrary,
  type MediaStreamSummary,
  type MediaType,
  mediaTypeLabel,
  type PersonCredit,
  type PersonDetail,
  type QualityOption,
  type SeasonItem,
  type StreamBundle,
  type SubtitleTrack,
  type VideoTrack,
} from "../../domain/entities/media";
import type { PlayInfoBundle, StreamPlaybackInfo } from "../../domain/entities/playback";

type RawRecord = Record<string, any>;

function asString(v: unknown, fallback = ""): string {
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return fallback;
}

function asOptionalString(v: unknown): string | undefined {
  const s = asString(v).trim();
  return s.length > 0 ? s : undefined;
}

function asNumber(v: unknown, fallback = 0): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function asOptionalNumber(v: unknown): number | undefined {
  if (v === null || v === undefined || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function asMediaType(raw: unknown): MediaType {
  switch (raw) {
    case "Movie":
    case "TV":
    case "Directory":
    case "Video":
    case "LiveChannel":
    case "Episode":
    case "Season":
      return raw;
    default:
      return "Video";
  }
}

function takeYear(value?: string): string | undefined {
  if (!value) return undefined;
  const t = value.trim();
  return t.length >= 4 ? t.slice(0, 4) : t || undefined;
}

function mapMediaStream(raw: RawRecord | undefined | null): MediaStreamSummary | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  return {
    resolutions: Array.isArray(raw.resolutions) ? raw.resolutions.map((r) => asString(r)) : [],
    audioType: asOptionalString(raw.audio_type),
    colorRangeType: asOptionalString(raw.color_range_type),
  };
}

function buildPosterSubtitle(raw: {
  type: MediaType;
  firstAirDate?: string;
  lastAirDate?: string;
  releaseDate?: string;
  seasonNumber: number;
  numberOfSeasons?: number;
  localNumberOfSeasons?: number;
  numberOfEpisodes?: number;
  localNumberOfEpisodes?: number;
  status?: string;
}): string {
  if (raw.type === "TV") {
    if (raw.firstAirDate && raw.lastAirDate) {
      const seasons = raw.localNumberOfSeasons ?? raw.numberOfSeasons ?? 0;
      return `共 ${seasons} 季 · ${takeYear(raw.firstAirDate)}~${takeYear(raw.lastAirDate)}`;
    }
    const seasons = raw.localNumberOfSeasons ?? raw.numberOfSeasons;
    if (seasons === 1 && raw.status === "Ended") {
      const eps = raw.localNumberOfEpisodes ?? raw.numberOfEpisodes ?? 0;
      const year = takeYear(raw.releaseDate);
      return year ? `共 ${eps} 集 · ${year}` : `共 ${eps} 集`;
    }
    if (raw.numberOfSeasons && raw.releaseDate) {
      return `第 ${raw.seasonNumber || 1} 季 · ${takeYear(raw.releaseDate)}`;
    }
    return takeYear(raw.releaseDate) ?? "剧集";
  }
  return takeYear(raw.releaseDate) ?? mediaTypeLabel(raw.type);
}

export function mapMediaLibrary(raw: RawRecord): MediaLibrary {
  return {
    guid: asString(raw.guid),
    title: asString(raw.title, "未命名媒体库"),
    category: asString(raw.category),
    posters: Array.isArray(raw.posters) ? raw.posters.map((p) => asString(p)).filter(Boolean) : [],
    viewType: asNumber(raw.view_type),
  };
}

export function mapMediaItem(raw: RawRecord): MediaItem {
  const type = asMediaType(raw.type);
  const firstAirDate = asOptionalString(raw.first_air_date);
  const lastAirDate = asOptionalString(raw.last_air_date);
  const releaseDate = asOptionalString(raw.release_date);
  const seasonNumber = asNumber(raw.season_number);
  const numberOfSeasons = asOptionalNumber(raw.number_of_seasons);
  const localNumberOfSeasons = asOptionalNumber(raw.local_number_of_seasons);
  const numberOfEpisodes = asOptionalNumber(raw.number_of_episodes);
  const localNumberOfEpisodes = asOptionalNumber(raw.local_number_of_episodes);
  const status = asOptionalString(raw.status);

  return {
    guid: asString(raw.guid),
    title: asString(raw.title, "未命名"),
    type,
    poster: asOptionalString(raw.poster ?? raw.posters),
    voteAverage: asOptionalString(raw.vote_average),
    releaseDate,
    firstAirDate,
    lastAirDate,
    seasonNumber,
    episodeNumber: asNumber(raw.episode_number),
    numberOfSeasons,
    numberOfEpisodes,
    localNumberOfSeasons,
    localNumberOfEpisodes,
    status,
    overview: asOptionalString(raw.overview),
    ancestorGuid: asOptionalString(raw.ancestor_guid),
    ancestorName: asOptionalString(raw.ancestor_name),
    duration: asOptionalNumber(raw.duration),
    isFavorite: asNumber(raw.is_favorite) === 1,
    isWatched: asNumber(raw.watched ?? raw.is_watched) === 1,
    mediaStream: mapMediaStream(raw.media_stream),
    genres: Array.isArray(raw.genres) ? raw.genres.map((g) => asNumber(g)) : [],
    subtitleText: buildPosterSubtitle({
      type,
      firstAirDate,
      lastAirDate,
      releaseDate,
      seasonNumber,
      numberOfSeasons,
      localNumberOfSeasons,
      numberOfEpisodes,
      localNumberOfEpisodes,
      status,
    }),
  };
}

export function mapContinueWatching(raw: RawRecord): ContinueWatchingItem {
  const type = asMediaType(raw.type);
  const title = asString(raw.title, "未命名");
  const tvTitle = asOptionalString(raw.tv_title);
  const seasonNumber = asNumber(raw.season_number);
  const episodeNumber = asNumber(raw.episode_number);
  const durationSeconds = Math.max(0, asNumber(raw.duration));
  const watchedSeconds = Math.max(0, asNumber(raw.ts));
  const progressRatio =
    durationSeconds > 0
      ? Math.min(1, Math.max(0, watchedSeconds / durationSeconds))
      : 0;

  const displayTitle = type === "Episode" && tvTitle ? tvTitle : title;
  const subtitleText =
    type === "Episode"
      ? `第 ${seasonNumber || 1} 季 · 第 ${episodeNumber || 1} 集`
      : mediaTypeLabel(type);

  return {
    guid: asString(raw.guid),
    title,
    displayTitle,
    subtitleText,
    type,
    poster: asOptionalString(raw.poster),
    voteAverage: asOptionalString(raw.vote_average),
    seasonNumber,
    episodeNumber,
    durationSeconds,
    watchedSeconds,
    progressRatio,
    isFavorite: asNumber(raw.is_favorite) === 1,
    isWatched: asNumber(raw.watched) === 1,
    parentGuid: asOptionalString(raw.parent_guid),
  };
}

export function mapMediaDetail(raw: RawRecord): MediaDetail {
  return {
    guid: asString(raw.guid),
    title: asString(raw.title),
    originalTitle: asOptionalString(raw.original_title),
    tvTitle: asString(raw.tv_title),
    parentTitle: asString(raw.parent_title),
    parentGuid: asString(raw.parent_guid),
    playItemGuid: asString(raw.play_item_guid),
    type: asMediaType(raw.type),
    poster: asOptionalString(raw.posters ?? raw.poster),
    backdrop: asOptionalString(raw.backdrops),
    voteAverage: asOptionalString(raw.vote_average),
    releaseDate: asOptionalString(raw.release_date),
    airDate: asOptionalString(raw.air_date),
    overview: asOptionalString(raw.overview),
    genres: Array.isArray(raw.genres) ? raw.genres.map((g) => asNumber(g)) : [],
    productionCountries: Array.isArray(raw.production_countries)
      ? raw.production_countries.map((c) => asString(c)).filter(Boolean)
      : [],
    contentRating: asOptionalString(raw.content_ratings),
    isFavorite: asNumber(raw.is_favorite) === 1,
    isWatched: asNumber(raw.is_watched ?? raw.watched) === 1,
    watchedTs: asNumber(raw.watched_ts),
    duration: asNumber(raw.duration),
    canPlay: asNumber(raw.can_play, 1) !== 0,
    playError: asOptionalString(raw.play_error),
    seasonNumber: asNumber(raw.season_number),
    episodeNumber: asNumber(raw.episode_number),
    numberOfSeasons: asNumber(raw.number_of_seasons),
    numberOfEpisodes: asNumber(raw.number_of_episodes),
    localNumberOfSeasons: asNumber(raw.local_number_of_seasons),
    localNumberOfEpisodes: asNumber(raw.local_number_of_episodes),
    ancestorName: asString(raw.ancestor_name),
    imdbId: asOptionalString(raw.imdb_id),
  };
}

export function mapSeasonItem(raw: RawRecord): SeasonItem {
  return {
    guid: asString(raw.guid),
    title: asString(raw.title, `第 ${asNumber(raw.season_number, 1)} 季`),
    tvTitle: asString(raw.tv_title),
    seasonNumber: asNumber(raw.season_number),
    episodeCount: asNumber(raw.local_number_of_episodes) || asNumber(raw.number_of_episodes),
    airDate: asOptionalString(raw.air_date),
    poster: asOptionalString(raw.poster),
    overview: asOptionalString(raw.overview),
    voteAverage: asOptionalString(raw.vote_average),
  };
}

export function mapEpisodeItem(raw: RawRecord): EpisodeItem {
  return {
    guid: asString(raw.guid),
    title: asString(raw.title, `第 ${asNumber(raw.episode_number, 1)} 集`),
    tvTitle: asString(raw.tv_title),
    parentGuid: asString(raw.parent_guid),
    seasonNumber: asNumber(raw.season_number),
    episodeNumber: asNumber(raw.episode_number),
    airDate: asOptionalString(raw.air_date),
    poster: asOptionalString(raw.poster),
    overview: asOptionalString(raw.overview),
    durationSeconds: asNumber(raw.duration) || asNumber(raw.runtime) * 60,
    watchedSeconds: asNumber(raw.ts) || asNumber(raw.watched_ts),
    isWatched: asNumber(raw.watched) === 1,
    fileName: asString(raw.file_name),
  };
}

export function mapPersonCredit(raw: RawRecord): PersonCredit {
  return {
    personGuid: asString(raw.person_guid || raw.guid),
    name: asString(raw.name),
    originalName: asOptionalString(raw.original_name),
    role: asString(raw.role),
    job: asString(raw.job),
    department: asString(raw.department),
    profilePath: asOptionalString(raw.profile_path || raw.profile),
  };
}

export function mapPersonDetail(raw: RawRecord): PersonDetail {
  return {
    guid: asString(raw.guid),
    name: asString(raw.name),
    originalName: asOptionalString(raw.original_name),
    profilePath: asOptionalString(raw.profile || raw.profile_path),
    biography: asOptionalString(raw.biography),
    imdbId: asOptionalString(raw.imdb_id),
    isFavorite: asNumber(raw.is_favorite) === 1,
  };
}

export function mapFileSummary(raw: RawRecord): FileSummary {
  return {
    guid: asString(raw.guid),
    path: asString(raw.path),
    fileName: asString(raw.file_name),
    sizeBytes: asNumber(raw.size),
    canPlay: asNumber(raw.can_play, 1) !== 0,
    playError: asOptionalString(raw.play_error),
  };
}

export function mapVideoTrack(raw: RawRecord): VideoTrack {
  return {
    guid: asString(raw.guid),
    mediaGuid: asString(raw.media_guid),
    title: asString(raw.title),
    resolutionType: asString(raw.resolution_type),
    colorRangeType: asString(raw.color_range_type, "SDR"),
    codecName: asString(raw.codec_name),
    profile: asString(raw.profile),
    width: asNumber(raw.width),
    height: asNumber(raw.height),
    bitDepth: asNumber(raw.bit_depth, 8),
    bitrate: asNumber(raw.bps),
    durationSeconds: asNumber(raw.duration),
    dvProfile: asNumber(raw.dv_profile),
    wrapper: asString(raw.wrapper),
  };
}

export function mapAudioTrack(raw: RawRecord): AudioTrack {
  return {
    guid: asString(raw.guid),
    mediaGuid: asString(raw.media_guid),
    title: asString(raw.title),
    codecName: asString(raw.codec_name),
    language: asString(raw.language, "und"),
    channels: asNumber(raw.channels, 2),
    channelLayout: asString(raw.channel_layout),
    sampleRate: asString(raw.sample_rate),
    isDefault: asNumber(raw.is_default) === 1,
    index: asNumber(raw.index),
  };
}

export function mapSubtitleTrack(raw: RawRecord): SubtitleTrack {
  return {
    guid: asString(raw.guid),
    mediaGuid: asString(raw.media_guid),
    title: asString(raw.title),
    codecName: asString(raw.codec_name),
    language: asString(raw.language, "und"),
    format: asString(raw.format),
    isDefault: asNumber(raw.is_default) === 1,
    isExternal: asNumber(raw.is_external) === 1,
    isBitmap: asNumber(raw.is_bitmap) === 1,
    index: asNumber(raw.index),
  };
}

export function mapQualityOption(raw: RawRecord): QualityOption {
  return {
    resolution: asString(raw.resolution),
    bitrate: asNumber(raw.bitrate),
    progressive: Boolean(raw.progressive),
    isM3u8: Boolean(raw.is_m3u8),
  };
}

export function mapStreamBundle(raw: RawRecord): StreamBundle {
  return {
    files: Array.isArray(raw.files) ? raw.files.map(mapFileSummary) : [],
    videoStreams: Array.isArray(raw.video_streams) ? raw.video_streams.map(mapVideoTrack) : [],
    audioStreams: Array.isArray(raw.audio_streams) ? raw.audio_streams.map(mapAudioTrack) : [],
    subtitleStreams: Array.isArray(raw.subtitle_streams)
      ? raw.subtitle_streams.map(mapSubtitleTrack)
      : [],
  };
}

export function mapPlayInfoBundle(raw: RawRecord): PlayInfoBundle {
  const playConfig = raw.play_config && typeof raw.play_config === "object"
    ? {
        skipOpeningSeconds: asNumber(raw.play_config.skip_opening),
        skipEndingSeconds: asNumber(raw.play_config.skip_ending),
      }
    : undefined;
  return {
    guid: asString(raw.guid),
    parentGuid: asString(raw.parent_guid),
    grandGuid: asString(raw.grand_guid),
    mediaGuid: asString(raw.media_guid),
    videoGuid: asString(raw.video_guid),
    audioGuid: asString(raw.audio_guid),
    subtitleGuid: asString(raw.subtitle_guid),
    resumeSeconds: asNumber(raw.ts),
    type: asString(raw.type),
    item: mapMediaDetail((raw.item ?? {}) as RawRecord),
    skipConfig: playConfig,
  };
}

export function mapStreamPlaybackInfo(raw: RawRecord): StreamPlaybackInfo {
  return {
    videoStream: mapVideoTrack((raw.video_stream ?? {}) as RawRecord),
    fileStream: mapFileSummary((raw.file_stream ?? {}) as RawRecord),
    audioStreams: Array.isArray(raw.audio_streams) ? raw.audio_streams.map(mapAudioTrack) : [],
    subtitleStreams: Array.isArray(raw.subtitle_streams)
      ? raw.subtitle_streams.map(mapSubtitleTrack)
      : [],
    qualities: Array.isArray(raw.qualities) ? raw.qualities.map(mapQualityOption) : [],
  };
}
