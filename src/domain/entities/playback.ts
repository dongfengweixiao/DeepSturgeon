import type {
  AudioTrack,
  EpisodeItem,
  FileSummary,
  MediaDetail,
  QualityOption,
  SubtitleTrack,
  VideoTrack,
} from "./media";

export type PlaybackEngineId = "erika-native" | "native-video" | "external-mpv";

export interface PlaybackEngineDescriptor {
  readonly id: PlaybackEngineId;
  readonly label: string;
  readonly description: string;
  readonly available: boolean;
  readonly reason?: string;
}

export interface SkipConfig {
  readonly skipOpeningSeconds: number;
  readonly skipEndingSeconds: number;
}

export interface PlayInfoBundle {
  readonly guid: string;
  readonly parentGuid: string;
  readonly grandGuid: string;
  readonly mediaGuid: string;
  readonly videoGuid: string;
  readonly audioGuid: string;
  readonly subtitleGuid: string;
  readonly resumeSeconds: number;
  readonly type: string;
  readonly item: MediaDetail;
  readonly skipConfig?: SkipConfig;
}

export interface StreamPlaybackInfo {
  readonly videoStream: VideoTrack;
  readonly fileStream: FileSummary;
  readonly audioStreams: readonly AudioTrack[];
  readonly subtitleStreams: readonly SubtitleTrack[];
  readonly qualities: readonly QualityOption[];
}

export interface ResolvedPlaybackSource {
  readonly directUrl: string;
  readonly proxiedUrl: string;
  readonly httpHeaders: Readonly<Record<string, string>>;
  readonly rawPlayLink: string | null;
  readonly playRecordLink: string;
  readonly isDirectLink: boolean;
  readonly startSeconds: number;
  readonly quality: QualityOption | null;
}

export interface PlaybackSession {
  readonly itemGuid: string;
  readonly parentGuid: string;
  readonly title: string;
  readonly subhead: string;
  readonly isEpisode: boolean;
  readonly durationSeconds: number;
  readonly playInfo: PlayInfoBundle;
  readonly streamInfo: StreamPlaybackInfo;
  readonly source: ResolvedPlaybackSource;
  readonly selectedAudio: AudioTrack | null;
  readonly selectedSubtitle: SubtitleTrack | null;
  readonly episodes: readonly EpisodeItem[];
  readonly nextEpisode: EpisodeItem | null;
}

export interface PlaybackProgressPayload {
  readonly itemGuid: string;
  readonly mediaGuid: string;
  readonly videoGuid: string;
  readonly audioGuid: string;
  readonly subtitleGuid?: string;
  readonly resolution: string;
  readonly bitrate: number;
  readonly positionSeconds: number;
  readonly durationSeconds: number;
  readonly playLink?: string;
  readonly deviceId: string;
  readonly deviceName: string;
}

export const PLAYBACK_SPEEDS: readonly number[] = [
  0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0,
];
