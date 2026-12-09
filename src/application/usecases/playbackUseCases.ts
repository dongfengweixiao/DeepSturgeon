import type {
  AudioTrack,
  EpisodeItem,
  QualityOption,
  SubtitleTrack,
  VideoTrack,
} from "../../domain/entities/media";
import type {
  PlaybackSession,
  ResolvedPlaybackSource,
} from "../../domain/entities/playback";
import type { AppSettings } from "../../domain/entities/settings";
import { DomainError, err, ok, type Result } from "../../domain/errors/domainError";
import type { AuthRepository, MediaRepository } from "../../domain/repositories";
import type {
  AuthSignerPort,
  ExternalLaunchResult,
  ExternalPlayerPort,
  MediaProxyPort,
} from "../../domain/services/ports";

function buildEpisodeSubhead(
  parentTitle: string,
  episodeNumber: number,
  episodeTitle: string,
): string {
  const parts: string[] = [];
  if (parentTitle.trim()) parts.push(parentTitle.trim());
  if (episodeNumber > 0) parts.push(`第 ${episodeNumber} 集`);
  if (episodeTitle.trim()) parts.push(episodeTitle.trim());
  return parts.join(" · ");
}

function requiresHlsTranscode(video: VideoTrack): boolean {
  return video.colorRangeType === "DolbyVision" && video.dvProfile === 5;
}

function isOriginalQuality(
  selected: QualityOption | null,
  qualities: readonly QualityOption[],
): boolean {
  const original = qualities[0];
  if (!selected || !original) return true;
  return (
    selected.resolution === original.resolution &&
    selected.bitrate === original.bitrate
  );
}

function generateSessionId(): string {
  return `ds-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function buildAuthHeaders(token: string, cookie: string): Record<string, string> {
  const headers: Record<string, string> = {
    "User-Agent":
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
    "x-trim-client": "web",
    "x-trim-client-version": "616",
  };
  if (token) {
    headers["Authorization"] = token;
  }
  if (cookie) {
    headers["Cookie"] = cookie;
  }
  return headers;
}

export class PlaybackUseCases {
  constructor(
    private readonly mediaRepo: MediaRepository,
    private readonly authRepo: AuthRepository,
    private readonly signer: AuthSignerPort,
    private readonly proxy: MediaProxyPort,
    private readonly externalPlayer: ExternalPlayerPort,
  ) {}

  async resolveSession(params: {
    itemGuid: string;
    mediaGuid?: string;
    audioGuid?: string;
    subtitleGuid?: string;
    quality?: QualityOption | null;
    forceHls?: boolean;
    settings: AppSettings;
  }): Promise<Result<PlaybackSession>> {
    const session = await this.authRepo.loadSession();
    if (!session) {
      return err(DomainError.unauthorized());
    }

    const playInfoRes = await this.mediaRepo.getPlayInfo(
      params.itemGuid,
      params.mediaGuid,
    );
    if (!playInfoRes.ok) {
      return playInfoRes;
    }
    const playInfo = playInfoRes.value;

    const ipHash = this.signer.md5Hex(session.token);
    const streamRes = await this.mediaRepo.getStreamPlaybackInfo(
      playInfo.mediaGuid,
      ipHash,
    );
    if (!streamRes.ok) {
      return streamRes;
    }
    const streamInfo = streamRes.value;

    const selectedAudio = this.selectAudio(
      streamInfo.audioStreams,
      params.audioGuid,
      playInfo.audioGuid,
    );
    const selectedSubtitle = this.selectSubtitle(
      streamInfo.subtitleStreams,
      params.subtitleGuid,
      playInfo.subtitleGuid,
    );
    const selectedQuality = params.quality ?? streamInfo.qualities[0] ?? null;

    const forceTranscode =
      Boolean(params.forceHls) ||
      !params.settings.preferDirectLink ||
      params.settings.forceH264 ||
      params.settings.forceSdr ||
      requiresHlsTranscode(streamInfo.videoStream) ||
      !isOriginalQuality(selectedQuality, streamInfo.qualities);

    const httpHeaders = buildAuthHeaders(session.token, session.cookie);
    const directPath = `/v/api/v1/media/range/${streamInfo.videoStream.mediaGuid}`;
    const directUrl = `${session.baseUrl.replace(/\/+$/, "")}${directPath}`;
    const directSource: ResolvedPlaybackSource = {
      directUrl,
      proxiedUrl: this.proxy.mediaUrl(directPath),
      httpHeaders,
      rawPlayLink: null,
      playRecordLink: generateSessionId(),
      isDirectLink: true,
      startSeconds: playInfo.resumeSeconds,
      quality: selectedQuality,
    };

    let source: ResolvedPlaybackSource;
    if (!forceTranscode) {
      source = directSource;
    } else {
      const hlsRes = await this.requestHlsSource({
        baseUrl: session.baseUrl,
        httpHeaders,
        videoStream: streamInfo.videoStream,
        mediaGuid: streamInfo.fileStream.guid,
        audioGuid: selectedAudio?.guid ?? playInfo.audioGuid,
        subtitleGuid: selectedSubtitle?.guid,
        quality: selectedQuality,
        startSeconds: playInfo.resumeSeconds,
        settings: params.settings,
      });
      if (!hlsRes.ok) {
        // Mirror FlyNarwhal: fnOS returns code 8192 when the server requires direct-link
        // playback instead of transcoding. Fall back to direct link unless caller
        // explicitly forced HLS after a direct-link failure.
        if (!params.forceHls && hlsRes.error.statusCode === 8192) {
          source = directSource;
        } else {
          return hlsRes;
        }
      } else {
        source = hlsRes.value;
      }
    }

    const isEpisode = playInfo.item.type === "Episode";
    let episodes: readonly EpisodeItem[] = [];
    let nextEpisode: EpisodeItem | null = null;
    if (isEpisode && playInfo.parentGuid) {
      const epRes = await this.mediaRepo.getEpisodes(playInfo.parentGuid);
      if (epRes.ok) {
        episodes = epRes.value;
        const idx = episodes.findIndex((ep) => ep.guid === playInfo.item.guid);
        if (idx >= 0 && idx + 1 < episodes.length) {
          nextEpisode = episodes[idx + 1] ?? null;
        }
      }
    }

    const title = isEpisode
      ? playInfo.item.tvTitle || playInfo.item.title || "正在播放"
      : playInfo.item.title || "正在播放";
    const subhead = isEpisode
      ? buildEpisodeSubhead(
          playInfo.item.parentTitle,
          playInfo.item.episodeNumber,
          playInfo.item.title,
        )
      : streamInfo.fileStream.fileName;

    return ok({
      itemGuid: playInfo.item.guid || params.itemGuid,
      parentGuid: playInfo.parentGuid,
      title,
      subhead,
      isEpisode,
      durationSeconds:
        streamInfo.videoStream.durationSeconds || playInfo.item.duration,
      playInfo,
      streamInfo,
      source,
      selectedAudio,
      selectedSubtitle,
      episodes,
      nextEpisode,
    });
  }

  async requestHlsSource(params: {
    baseUrl: string;
    httpHeaders: Readonly<Record<string, string>>;
    videoStream: VideoTrack;
    mediaGuid: string;
    audioGuid: string;
    subtitleGuid?: string;
    quality: QualityOption | null;
    startSeconds: number;
    settings: AppSettings;
  }): Promise<Result<ResolvedPlaybackSource>> {
    const isSdr = params.videoStream.colorRangeType.toLowerCase() === "sdr";
    const useH264 =
      params.settings.forceH264 ||
      params.videoStream.profile.toLowerCase() === "rext";

    const linkRes = await this.mediaRepo.requestTranscodePlayLink({
      mediaGuid: params.mediaGuid,
      videoGuid: params.videoStream.guid,
      videoEncoder: useH264 ? "h264" : params.videoStream.codecName || "h264",
      resolution:
        params.quality?.resolution || params.videoStream.resolutionType || "1080P",
      bitrate: params.quality?.bitrate || params.videoStream.bitrate || 0,
      startTimestamp: Math.max(0, Math.floor(params.startSeconds)),
      audioGuid: params.audioGuid,
      subtitleGuid: params.subtitleGuid,
      forcedSdr: !isSdr && params.settings.forceSdr,
    });

    if (!linkRes.ok) {
      return linkRes;
    }

    const rawPlayLink = linkRes.value;
    const directUrl =
      rawPlayLink.startsWith("http://") || rawPlayLink.startsWith("https://")
        ? rawPlayLink
        : `${params.baseUrl.replace(/\/+$/, "")}${rawPlayLink.startsWith("/") ? rawPlayLink : `/${rawPlayLink}`}`;

    return ok({
      directUrl,
      proxiedUrl: this.proxy.mediaUrl(rawPlayLink),
      httpHeaders: params.httpHeaders,
      rawPlayLink,
      playRecordLink: rawPlayLink,
      isDirectLink: false,
      startSeconds: params.startSeconds,
      quality: params.quality,
    });
  }

  async reportProgress(session: PlaybackSession, positionSeconds: number): Promise<void> {
    const deviceId = await this.authRepo.getOrCreateDeviceId();
    const clampedPos = Math.max(0, Math.floor(positionSeconds));
    await this.mediaRepo.reportPlaybackProgress({
      itemGuid: session.itemGuid,
      mediaGuid: session.streamInfo.fileStream.guid,
      videoGuid: session.streamInfo.videoStream.guid,
      audioGuid: session.selectedAudio?.guid ?? "",
      subtitleGuid: session.selectedSubtitle?.guid,
      resolution:
        session.source.quality?.resolution ||
        session.streamInfo.videoStream.resolutionType,
      bitrate:
        session.source.quality?.bitrate ||
        session.streamInfo.videoStream.bitrate,
      positionSeconds: clampedPos,
      durationSeconds: session.durationSeconds,
      playLink: session.source.playRecordLink,
      deviceId,
      deviceName: "DeepSturgeon NSH Desktop",
    });
  }

  async quitSession(session: PlaybackSession): Promise<void> {
    if (!session.source.isDirectLink && session.source.rawPlayLink) {
      await this.mediaRepo.quitTranscodeSession(session.source.rawPlayLink);
    }
  }

  async launchExternalMpv(
    session: PlaybackSession,
    startSeconds: number,
    mpvPath?: string,
  ): Promise<ExternalLaunchResult> {
    const authSession = await this.authRepo.loadSession();
    const headers: Record<string, string> = {};
    if (authSession?.token) headers["Authorization"] = authSession.token;
    if (authSession?.cookie) headers["Cookie"] = authSession.cookie;

    // Prefer loopback proxy URL if running so mpv gets seamless header + redirect handling;
    // still pass auth headers for direct connections.
    const proxyStatus = this.proxy.status();
    const targetUrl = proxyStatus.running
      ? session.source.proxiedUrl
      : session.source.directUrl;

    return this.externalPlayer.launchMpv({
      url: targetUrl,
      title: session.subhead
        ? `${session.title} - ${session.subhead}`
        : session.title,
      startSeconds: Math.max(0, Math.floor(startSeconds)),
      headers,
      binaryPath: mpvPath,
    });
  }

  private selectAudio(
    tracks: readonly AudioTrack[],
    requestedGuid?: string,
    echoedGuid?: string,
  ): AudioTrack | null {
    if (requestedGuid) {
      return tracks.find((t) => t.guid === requestedGuid) ?? tracks[0] ?? null;
    }
    if (echoedGuid) {
      const matched = tracks.find((t) => t.guid === echoedGuid);
      if (matched) return matched;
    }
    return tracks.find((t) => t.isDefault) ?? tracks[0] ?? null;
  }

  private selectSubtitle(
    tracks: readonly SubtitleTrack[],
    requestedGuid?: string,
    echoedGuid?: string,
  ): SubtitleTrack | null {
    if (requestedGuid === "") {
      return null;
    }
    if (requestedGuid) {
      return tracks.find((t) => t.guid === requestedGuid) ?? null;
    }
    if (echoedGuid) {
      const matched = tracks.find((t) => t.guid === echoedGuid);
      if (matched) return matched;
    }
    return tracks.find((t) => t.isDefault) ?? null;
  }
}
