import type { AuthSession, LoginHistoryEntry, UserProfile } from "../entities/auth";
import type {
  BrowseQuery,
  ContinueWatchingItem,
  EpisodeItem,
  GenreTag,
  LibraryFilterOptions,
  MediaDetail,
  MediaItem,
  MediaLibrary,
  PagedResult,
  PersonCredit,
  PersonDetail,
  SeasonItem,
  StreamBundle,
} from "../entities/media";
import type {
  PlaybackProgressPayload,
  PlayInfoBundle,
  StreamPlaybackInfo,
} from "../entities/playback";
import type { AppSettings } from "../entities/settings";
import type { Result } from "../errors/domainError";

export interface AuthRepository {
  login(params: {
    baseUrl: string;
    username: string;
    password: string;
    isRelay: boolean;
  }): Promise<Result<AuthSession>>;
  loadSession(): Promise<AuthSession | null>;
  saveSession(session: AuthSession): Promise<void>;
  clearSession(): Promise<void>;
  loadLoginHistory(): Promise<readonly LoginHistoryEntry[]>;
  saveLoginHistory(entries: readonly LoginHistoryEntry[]): Promise<void>;
  getOrCreateDeviceId(): Promise<string>;
}

export interface UserRepository {
  getUserProfile(): Promise<Result<UserProfile>>;
  logoutRemote(): Promise<Result<boolean>>;
}

export interface MediaRepository {
  getMediaLibraries(): Promise<Result<readonly MediaLibrary[]>>;
  getMediaSummary(): Promise<Result<Record<string, number>>>;
  getContinueWatching(): Promise<Result<readonly ContinueWatchingItem[]>>;
  browseItems(query: BrowseQuery): Promise<Result<PagedResult<MediaItem>>>;
  searchItems(keyword: string): Promise<Result<readonly MediaItem[]>>;
  getItemDetail(guid: string): Promise<Result<MediaDetail>>;
  getStreamList(guid: string): Promise<Result<StreamBundle | null>>;
  getSeasons(tvGuid: string): Promise<Result<readonly SeasonItem[]>>;
  getEpisodes(seasonGuid: string): Promise<Result<readonly EpisodeItem[]>>;
  getPersonList(itemGuid: string): Promise<Result<readonly PersonCredit[]>>;
  getPersonDetail(personGuid: string): Promise<Result<PersonDetail>>;
  getPersonWorks(personGuid: string, job: string): Promise<Result<readonly MediaItem[]>>;
  setFavorite(guid: string, favorite: boolean): Promise<Result<boolean>>;
  setWatched(guid: string, watched: boolean): Promise<Result<boolean>>;
  getPlayInfo(itemGuid: string, mediaGuid?: string): Promise<Result<PlayInfoBundle>>;
  getStreamPlaybackInfo(mediaGuid: string, ipHash: string): Promise<Result<StreamPlaybackInfo>>;
  requestTranscodePlayLink(params: {
    mediaGuid: string;
    videoGuid: string;
    videoEncoder: string;
    resolution: string;
    bitrate: number;
    startTimestamp: number;
    audioGuid: string;
    subtitleGuid?: string;
    forcedSdr: boolean;
  }): Promise<Result<string>>;
  reportPlaybackProgress(payload: PlaybackProgressPayload): Promise<Result<boolean>>;
  quitTranscodeSession(playLink: string): Promise<Result<boolean>>;
}

export interface TagRepository {
  getGenres(language?: string): Promise<Result<readonly GenreTag[]>>;
  getLibraryFilters(params: {
    ancestorGuid?: string;
    isFavorite: boolean;
    type?: string;
  }): Promise<Result<LibraryFilterOptions>>;
}

export interface SettingsRepository {
  loadSettings(): Promise<AppSettings>;
  saveSettings(settings: AppSettings): Promise<void>;
}
