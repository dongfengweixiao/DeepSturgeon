export type MediaType =
  | "Movie"
  | "TV"
  | "Directory"
  | "Video"
  | "LiveChannel"
  | "Episode"
  | "Season";

export const COMMON_MEDIA_TYPES: readonly MediaType[] = [
  "Movie",
  "TV",
  "Directory",
  "Video",
];

export const LIBRARY_BROWSE_MEDIA_TYPES: readonly MediaType[] = [
  "Movie",
  "TV",
  "Directory",
  "Video",
  "LiveChannel",
];

export function mediaTypeLabel(type?: string | null): string {
  switch (type) {
    case "Movie":
      return "电影";
    case "TV":
      return "剧集";
    case "Directory":
      return "目录";
    case "Video":
      return "视频";
    case "LiveChannel":
      return "直播";
    case "Episode":
      return "分集";
    case "Season":
      return "季";
    default:
      return "影音";
  }
}

export function mediaTypesForCategory(category?: string | null): readonly MediaType[] {
  switch (category) {
    case "movie":
      return ["Movie"];
    case "tv":
      return ["TV"];
    case "video":
      return ["Directory", "Video"];
    case "live":
      return ["LiveChannel"];
    default:
      return COMMON_MEDIA_TYPES;
  }
}

export interface MediaStreamSummary {
  readonly resolutions: readonly string[];
  readonly audioType?: string;
  readonly colorRangeType?: string;
}

export interface MediaLibrary {
  readonly guid: string;
  readonly title: string;
  readonly category: string;
  readonly posters: readonly string[];
  readonly viewType: number;
}

export interface MediaItem {
  readonly guid: string;
  readonly title: string;
  readonly type: MediaType;
  readonly poster?: string;
  readonly voteAverage?: string;
  readonly releaseDate?: string;
  readonly firstAirDate?: string;
  readonly lastAirDate?: string;
  readonly seasonNumber: number;
  readonly episodeNumber: number;
  readonly numberOfSeasons?: number;
  readonly numberOfEpisodes?: number;
  readonly localNumberOfSeasons?: number;
  readonly localNumberOfEpisodes?: number;
  readonly status?: string;
  readonly overview?: string;
  readonly ancestorGuid?: string;
  readonly ancestorName?: string;
  readonly duration?: number;
  readonly isFavorite: boolean;
  readonly isWatched: boolean;
  readonly mediaStream?: MediaStreamSummary;
  readonly genres: readonly number[];
  readonly subtitleText: string;
}

export interface ContinueWatchingItem {
  readonly guid: string;
  readonly title: string;
  readonly displayTitle: string;
  readonly subtitleText: string;
  readonly type: MediaType;
  readonly poster?: string;
  readonly voteAverage?: string;
  readonly seasonNumber: number;
  readonly episodeNumber: number;
  readonly durationSeconds: number;
  readonly watchedSeconds: number;
  readonly progressRatio: number;
  readonly isFavorite: boolean;
  readonly isWatched: boolean;
  readonly parentGuid?: string;
}

export interface MediaDetail {
  readonly guid: string;
  readonly title: string;
  readonly originalTitle?: string;
  readonly tvTitle: string;
  readonly parentTitle: string;
  readonly parentGuid: string;
  readonly playItemGuid: string;
  readonly type: MediaType;
  readonly poster?: string;
  readonly backdrop?: string;
  readonly voteAverage?: string;
  readonly releaseDate?: string;
  readonly airDate?: string;
  readonly overview?: string;
  readonly genres: readonly number[];
  readonly productionCountries: readonly string[];
  readonly contentRating?: string;
  readonly isFavorite: boolean;
  readonly isWatched: boolean;
  readonly watchedTs: number;
  readonly duration: number;
  readonly canPlay: boolean;
  readonly playError?: string;
  readonly seasonNumber: number;
  readonly episodeNumber: number;
  readonly numberOfSeasons: number;
  readonly numberOfEpisodes: number;
  readonly localNumberOfSeasons: number;
  readonly localNumberOfEpisodes: number;
  readonly ancestorName: string;
  readonly imdbId?: string;
}

export interface SeasonItem {
  readonly guid: string;
  readonly title: string;
  readonly tvTitle: string;
  readonly seasonNumber: number;
  readonly episodeCount: number;
  readonly airDate?: string;
  readonly poster?: string;
  readonly overview?: string;
  readonly voteAverage?: string;
}

export interface EpisodeItem {
  readonly guid: string;
  readonly title: string;
  readonly tvTitle: string;
  readonly parentGuid: string;
  readonly seasonNumber: number;
  readonly episodeNumber: number;
  readonly airDate?: string;
  readonly poster?: string;
  readonly overview?: string;
  readonly durationSeconds: number;
  readonly watchedSeconds: number;
  readonly isWatched: boolean;
  readonly fileName: string;
}

export interface PersonCredit {
  readonly personGuid: string;
  readonly name: string;
  readonly originalName?: string;
  readonly role: string;
  readonly job: string;
  readonly department: string;
  readonly profilePath?: string;
}

export interface PersonDetail {
  readonly guid: string;
  readonly name: string;
  readonly originalName?: string;
  readonly profilePath?: string;
  readonly biography?: string;
  readonly imdbId?: string;
  readonly isFavorite: boolean;
}

export interface FileSummary {
  readonly guid: string;
  readonly path: string;
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly canPlay: boolean;
  readonly playError?: string;
}

export interface VideoTrack {
  readonly guid: string;
  readonly mediaGuid: string;
  readonly title: string;
  readonly resolutionType: string;
  readonly colorRangeType: string;
  readonly codecName: string;
  readonly profile: string;
  readonly width: number;
  readonly height: number;
  readonly bitDepth: number;
  readonly bitrate: number;
  readonly durationSeconds: number;
  readonly dvProfile: number;
  readonly wrapper: string;
}

export interface AudioTrack {
  readonly guid: string;
  readonly mediaGuid: string;
  readonly title: string;
  readonly codecName: string;
  readonly language: string;
  readonly channels: number;
  readonly channelLayout: string;
  readonly sampleRate: string;
  readonly isDefault: boolean;
  readonly index: number;
}

export interface SubtitleTrack {
  readonly guid: string;
  readonly mediaGuid: string;
  readonly title: string;
  readonly codecName: string;
  readonly language: string;
  readonly format: string;
  readonly isDefault: boolean;
  readonly isExternal: boolean;
  readonly isBitmap: boolean;
  readonly index: number;
}

export interface QualityOption {
  readonly resolution: string;
  readonly bitrate: number;
  readonly progressive: boolean;
  readonly isM3u8: boolean;
}

export interface StreamBundle {
  readonly files: readonly FileSummary[];
  readonly videoStreams: readonly VideoTrack[];
  readonly audioStreams: readonly AudioTrack[];
  readonly subtitleStreams: readonly SubtitleTrack[];
}

export interface GenreTag {
  readonly id: number;
  readonly name: string;
}

export interface LibraryFilterOptions {
  readonly genres: readonly number[];
  readonly resolutions: readonly string[];
  readonly colorRanges: readonly string[];
  readonly audioTypes: readonly string[];
  readonly locates: readonly string[];
  readonly decades: readonly string[];
}

export interface BrowseQuery {
  readonly ancestorGuid?: string;
  readonly category?: string;
  readonly favoriteOnly?: boolean;
  readonly page: number;
  readonly pageSize: number;
  readonly sortColumn: "create_time" | "air_date" | "vote_average" | "title";
  readonly sortType: "DESC" | "ASC";
  readonly genreId?: number;
  readonly resolution?: string;
  readonly colorRange?: string;
  readonly decade?: string;
  readonly watched?: "0" | "1";
}

export interface PagedResult<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly libraryName?: string;
}
