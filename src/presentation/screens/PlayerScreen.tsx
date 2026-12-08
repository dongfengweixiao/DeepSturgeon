import {
  cleanup,
  effect,
  keymap,
  Scroll,
  signal,
  Text,
  Video,
  type VideoRef,
  View,
} from "nsh";
import { Button, Slider } from "nsh/base";
import { currentWindow, isAvailable as isDesktopAvailable } from "nsh/desktop";
import type { JSX } from "nsh";
import type { QualityOption } from "../../domain/entities/media";
import {
  PLAYBACK_SPEEDS,
  type PlaybackSession,
} from "../../domain/entities/playback";
import { ActionButton, EmptyView, LoadingView, TagChip } from "../components/uiPrimitives";
import { AppStoreContext } from "../state/appStore";
import { formatBitrate, formatDuration } from "../utils/formatters";

export function PlayerScreen(props: {
  guid: string;
  mediaGuid?: string;
  audioGuid?: string;
  subtitleGuid?: string;
}): JSX.Element {
  const store = AppStoreContext();

  const currentGuid = signal<string>(props.guid);
  const loading = signal<boolean>(true);
  const error = signal<string | null>(null);
  const session = signal<PlaybackSession | null>(null);

  const paused = signal<boolean>(false);
  const muted = signal<boolean>(false);
  const volume = signal<number>(1.0);
  const rate = signal<number>(store.settings().defaultPlaybackRate);
  const currentTime = signal<number>(0);
  const duration = signal<number>(0);
  const buffering = signal<boolean>(false);
  const isFullscreen = signal<boolean>(false);
  const showEpisodes = signal<boolean>(false);
  const showQualityPanel = signal<boolean>(false);
  const hasFallenBackToHls = signal<boolean>(false);

  let videoRef: VideoRef | null = null;
  let pendingInitialSeek = 0;
  let lastReportedSecond = -1;

  async function loadMedia(
    targetGuid: string,
    opts?: { quality?: QualityOption | null; forceHls?: boolean },
  ): Promise<void> {
    const prev = session();
    if (prev) {
      void store.container.playback.reportProgress(prev, currentTime());
      void store.container.playback.quitSession(prev);
    }

    loading.set(true);
    error.set(null);
    buffering.set(false);

    const res = await store.container.playback.resolveSession({
      itemGuid: targetGuid,
      mediaGuid: targetGuid === props.guid ? props.mediaGuid : undefined,
      audioGuid: targetGuid === props.guid ? props.audioGuid : undefined,
      subtitleGuid: targetGuid === props.guid ? props.subtitleGuid : undefined,
      quality: opts?.quality,
      forceHls: opts?.forceHls,
      settings: store.settings(),
    });

    loading.set(false);
    if (!res.ok) {
      error.set(res.error.message);
      return;
    }

    session.set(res.value);
    duration.set(res.value.durationSeconds);
    currentTime.set(res.value.source.startSeconds);
    pendingInitialSeek = res.value.source.startSeconds;
    lastReportedSecond = res.value.source.startSeconds;
    paused.set(false);
  }

  effect(() => {
    hasFallenBackToHls.set(false);
    void loadMedia(currentGuid());
  });

  // Periodic playback progress sync every 15s
  const progressTimer = setInterval(() => {
    const active = session();
    const pos = Math.floor(currentTime());
    if (active && !paused() && Math.abs(pos - lastReportedSecond) >= 12) {
      lastReportedSecond = pos;
      void store.container.playback.reportProgress(active, pos);
    }
  }, 15000);

  cleanup(() => {
    clearInterval(progressTimer);
    const active = session();
    if (active) {
      void store.container.playback.reportProgress(active, currentTime());
      void store.container.playback.quitSession(active);
    }
    if (isDesktopAvailable && isFullscreen()) {
      try {
        currentWindow().setMode("normal");
      } catch {
        // Ignore window teardown errors.
      }
    }
  });

  function seekTo(seconds: number): void {
    const maxDur = duration() || session()?.durationSeconds || 0;
    const target = Math.max(0, maxDur > 0 ? Math.min(seconds, maxDur) : seconds);
    currentTime.set(target);
    videoRef?.seek(target);
  }

  function togglePause(): void {
    const next = !paused();
    paused.set(next);
    const active = session();
    if (next && active) {
      void store.container.playback.reportProgress(active, currentTime());
    }
  }

  function toggleFullscreen(): void {
    if (!isDesktopAvailable) return;
    try {
      const next = !isFullscreen();
      currentWindow().setMode(next ? "fullScreen" : "normal");
      isFullscreen.set(next);
    } catch {
      store.notify("当前环境不支持窗口全屏切换", "info");
    }
  }

  function handleBack(): void {
    if (isDesktopAvailable && isFullscreen()) {
      try {
        currentWindow().setMode("normal");
      } catch {
        // Ignore
      }
      isFullscreen.set(false);
    }
    store.router.back();
  }

  async function handleLaunchMpv(): Promise<void> {
    const active = session();
    if (!active) return;
    paused.set(true);
    const res = await store.container.playback.launchExternalMpv(
      active,
      currentTime(),
      store.settings().mpvPath,
    );
    store.notify(res.message, res.launched ? "success" : "error");
  }

  function handleVideoError(errMsg: string): void {
    const active = session();
    // Automatic direct-link -> HLS fallback, mirroring FlyNarwhal behavior
    if (active && active.source.isDirectLink && !hasFallenBackToHls()) {
      hasFallenBackToHls.set(true);
      store.notify("直链解码不兼容，正在自动切换至 HLS 转码流…", "info");
      void loadMedia(active.itemGuid, {
        quality: active.source.quality,
        forceHls: true,
      });
      return;
    }
    error.set(`播放失败：${errMsg}（可点击右上角使用外部 mpv 播放）`);
  }

  // Keyboard shortcuts
  try {
    keymap.bind(
      {
        space: () => togglePause(),
        left: () => seekTo(currentTime() - 10),
        right: () => seekTo(currentTime() + 10),
        m: () => muted.set(!muted()),
        f: () => toggleFullscreen(),
        escape: () => {
          if (isFullscreen()) {
            toggleFullscreen();
          } else {
            handleBack();
          }
        },
      },
      { when: "notEditing", overFocused: "pointer" },
    );
  } catch {
    // Ignore keymap registration errors in constrained environments.
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#02060D" }}>
      {/* Top cinema header */}
      <View
        style={{
          paddingHorizontal: 18,
          paddingVertical: 12,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          backgroundColor: "rgba(6, 13, 23, 0.92)",
          borderBottomWidth: 1,
          borderBottomColor: "#14263D",
          gap: 12,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
          <ActionButton label="← 返回" variant="ghost" small onPress={handleBack} />
          <View style={{ flex: 1, gap: 1 }}>
            <Text class="text-foreground font-bold" style={{ fontSize: 15, numberOfLines: 1 }}>
              {session()?.title ?? "正在加载播放器…"}
            </Text>
            <If when={Boolean(session()?.subhead)}>
              <Text class="text-muted-foreground" style={{ fontSize: 11, numberOfLines: 1 }}>
                {session()?.subhead}
              </Text>
            </If>
          </View>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <If when={session() !== null}>
            <View class="px-2.5 py-1 rounded-full bg-secondary border border-border">
              <Text class="text-primary font-semibold" style={{ fontSize: 11 }}>
                {session()?.source.isDirectLink ? "原画直链" : "HLS 转码"}
              </Text>
            </View>
          </If>

          <If when={Boolean(session()?.source.isDirectLink)}>
            <ActionButton
              label="切至 HLS"
              variant="ghost"
              small
              onPress={() => {
                const active = session();
                if (!active) return;
                hasFallenBackToHls.set(true);
                void loadMedia(active.itemGuid, {
                  quality: active.source.quality,
                  forceHls: true,
                });
              }}
            />
          </If>

          <If when={(session()?.episodes.length ?? 0) > 0}>
            <ActionButton
              label={`选集 (${session()?.episodes.length})`}
              variant="secondary"
              small
              onPress={() => showEpisodes.set(!showEpisodes())}
            />
          </If>

          <ActionButton
            label="外部 mpv"
            variant="secondary"
            small
            disabled={session() === null}
            onPress={() => void handleLaunchMpv()}
          />

          <ActionButton
            label={isFullscreen() ? "退出全屏" : "全屏"}
            variant="ghost"
            small
            onPress={toggleFullscreen}
          />
        </View>
      </View>

      {/* Main video canvas + optional episode drawer */}
      <View style={{ flex: 1, flexDirection: "row" }}>
        <View style={{ flex: 1, position: "relative", backgroundColor: "#000000" }}>
          <If when={!loading()} else={<LoadingView message="正在协商音视频流并建立本地代理…" />}>
            <If
              when={!error() && session() !== null}
              else={
                <EmptyView
                  title="视频加载受阻"
                  description={error() ?? "未获取到有效播放流"}
                  actionLabel="使用外部 mpv 播放"
                  onAction={() => void handleLaunchMpv()}
                />
              }
            >
              <If when={session()}>
                {(active) => (
                  <View style={{ flex: 1, position: "relative" }}>
                    <Video
                      ref={(node) => {
                        videoRef = node;
                      }}
                      src={active().source.proxiedUrl}
                      paused={paused()}
                      muted={muted()}
                      volume={volume()}
                      rate={rate()}
                      controls={false}
                      style={{ flex: 1, backgroundColor: "#000000" }}
                      onLoad={(e) => {
                        if (e.duration > 0) duration.set(e.duration);
                        if (pendingInitialSeek > 3) {
                          const target = pendingInitialSeek;
                          pendingInitialSeek = 0;
                          videoRef?.seek(target);
                        }
                      }}
                      onProgress={(e) => {
                        currentTime.set(e.currentTime);
                        if (e.duration > 0) duration.set(e.duration);
                      }}
                      onBuffer={(e) => buffering.set(e.isBuffering)}
                      onEnd={() => {
                        const next = active().nextEpisode;
                        if (next && store.settings().autoPlayNextEpisode) {
                          store.notify(`即将自动播放下一集：第 ${next.episodeNumber} 集`, "info");
                          currentGuid.set(next.guid);
                        } else {
                          paused.set(true);
                        }
                      }}
                      onError={(e) => handleVideoError(e.message)}
                    />

                    <If when={buffering()}>
                      <View
                        style={{
                          position: "absolute",
                          top: 16,
                          right: 16,
                          backgroundColor: "rgba(6, 13, 23, 0.85)",
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 8,
                        }}
                      >
                        <Text class="text-primary font-medium" style={{ fontSize: 12 }}>
                          缓冲中…
                        </Text>
                      </View>
                    </If>
                  </View>
                )}
              </If>
            </If>
          </If>
        </View>

        {/* Episode Drawer */}
        <If when={showEpisodes() && (session()?.episodes.length ?? 0) > 0}>
          <View
            class="bg-card border-l border-border"
            style={{ width: 280, padding: 14, gap: 10 }}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text class="text-foreground font-bold" style={{ fontSize: 14 }}>
                剧集选集
              </Text>
              <ActionButton
                label="关闭"
                variant="ghost"
                small
                onPress={() => showEpisodes.set(false)}
              />
            </View>
            <Scroll style={{ flex: 1 }} contentStyle={{ gap: 6 }}>
              <Each of={session()?.episodes ?? []} key={(ep) => ep.guid}>
                {(ep) => {
                  const isCurrent = () => ep().guid === session()?.itemGuid;
                  return (
                    <Button
                      class={
                        isCurrent()
                          ? "px-3 py-2.5 rounded-lg bg-accent border border-primary"
                          : "px-3 py-2.5 rounded-lg bg-secondary/60 hover:bg-secondary"
                      }
                      onPress={() => {
                        showEpisodes.set(false);
                        currentGuid.set(ep().guid);
                      }}
                    >
                      <Text
                        class={isCurrent() ? "text-primary font-bold" : "text-foreground font-medium"}
                        style={{ fontSize: 13, numberOfLines: 1 }}
                      >
                        E{String(ep().episodeNumber).padStart(2, "0")} · {ep().title}
                      </Text>
                    </Button>
                  );
                }}
              </Each>
            </Scroll>
          </View>
        </If>
      </View>

      {/* Quality picker popover strip */}
      <If when={showQualityPanel() && (session()?.streamInfo.qualities.length ?? 0) > 0}>
        <View
          class="bg-card border-t border-border"
          style={{ paddingHorizontal: 20, paddingVertical: 10, flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}
        >
          <Text class="text-muted-foreground font-medium" style={{ fontSize: 12 }}>
            切换清晰度：
          </Text>
          <Each of={session()?.streamInfo.qualities ?? []} key={(q) => `${q.resolution}-${q.bitrate}`}>
            {(q) => {
              const activeQ = session()?.source.quality;
              const isSelected =
                activeQ?.resolution === q().resolution && activeQ?.bitrate === q().bitrate;
              return (
                <TagChip
                  label={`${q().resolution} ${formatBitrate(q().bitrate)}`.trim()}
                  selected={isSelected}
                  onPress={() => {
                    showQualityPanel.set(false);
                    const active = session();
                    if (active) {
                      void loadMedia(active.itemGuid, { quality: q() });
                    }
                  }}
                />
              );
            }}
          </Each>
        </View>
      </If>

      {/* Bottom control dock */}
      <View
        style={{
          paddingHorizontal: 20,
          paddingVertical: 12,
          backgroundColor: "rgba(6, 13, 23, 0.95)",
          borderTopWidth: 1,
          borderTopColor: "#14263D",
          gap: 10,
        }}
      >
        {/* Scrubber */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Text class="text-foreground font-medium" style={{ fontSize: 12, width: 58 }}>
            {formatDuration(currentTime())}
          </Text>
          <View style={{ flex: 1 }}>
            <Slider
              value={currentTime()}
              min={0}
              max={Math.max(1, duration() || session()?.durationSeconds || 1)}
              step={1}
              trackClass="h-5 justify-center"
              indicatorClass="h-1.5 rounded-full bg-secondary"
              rangeClass="rounded-full bg-primary"
              thumbClass="w-3.5 h-3.5 rounded-full bg-primary"
              onChange={(e) => {
                if (typeof e.value === "number") {
                  currentTime.set(e.value);
                }
              }}
              onChangeEnd={(e) => {
                if (typeof e.value === "number") {
                  seekTo(e.value);
                }
              }}
            />
          </View>
          <Text class="text-muted-foreground font-medium" style={{ fontSize: 12, width: 58, textAlign: "right" }}>
            {formatDuration(duration() || session()?.durationSeconds || 0)}
          </Text>
        </View>

        {/* Playback buttons row */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <ActionButton
              label={paused() ? "▶ 播放" : "⏸ 暂停"}
              small
              onPress={togglePause}
            />
            <ActionButton
              label="-10s"
              variant="secondary"
              small
              onPress={() => seekTo(currentTime() - 10)}
            />
            <ActionButton
              label="+10s"
              variant="secondary"
              small
              onPress={() => seekTo(currentTime() + 10)}
            />
            <If when={Boolean(session()?.nextEpisode)}>
              <ActionButton
                label="下一集 ⏭"
                variant="secondary"
                small
                onPress={() => {
                  const next = session()?.nextEpisode;
                  if (next) currentGuid.set(next.guid);
                }}
              />
            </If>
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            {/* Speed cycle */}
            <ActionButton
              label={`${rate()}x`}
              variant="ghost"
              small
              onPress={() => {
                const idx = PLAYBACK_SPEEDS.indexOf(rate());
                const next = PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length] ?? 1.0;
                rate.set(next);
              }}
            />

            {/* Quality selector */}
            <If when={(session()?.streamInfo.qualities.length ?? 0) > 0}>
              <ActionButton
                label={session()?.source.quality?.resolution ?? "原画"}
                variant="ghost"
                small
                onPress={() => showQualityPanel.set(!showQualityPanel())}
              />
            </If>

            {/* Mute + Volume */}
            <ActionButton
              label={muted() || volume() === 0 ? "🔇" : "🔊"}
              variant="ghost"
              small
              onPress={() => muted.set(!muted())}
            />
            <View style={{ width: 92 }}>
              <Slider
                value={muted() ? 0 : volume()}
                min={0}
                max={1}
                step={0.05}
                trackClass="h-5 justify-center"
                indicatorClass="h-1 rounded-full bg-secondary"
                rangeClass="rounded-full bg-primary"
                thumbClass="w-3 h-3 rounded-full bg-foreground"
                onChange={(e) => {
                  if (typeof e.value === "number") {
                    muted.set(e.value === 0);
                    volume.set(e.value);
                  }
                }}
              />
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}
