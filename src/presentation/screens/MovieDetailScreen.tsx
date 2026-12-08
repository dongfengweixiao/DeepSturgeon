import { effect, Image, Scroll, signal, Text, untracked, View } from "nsh";
import { Button } from "nsh/base";
import type { JSX } from "nsh";
import type { MovieDetailBundle } from "../../application/usecases/detailUseCases";
import {
  ActionButton,
  EmptyView,
  LoadingView,
  RatingPill,
  TagChip,
} from "../components/uiPrimitives";
import { AppStoreContext } from "../state/appStore";
import {
  formatBitrate,
  formatBytes,
  formatDuration,
  formatLanguage,
  formatMinutes,
} from "../utils/formatters";

export function MovieDetailScreen(props: { guid: string }): JSX.Element {
  const store = AppStoreContext();
  const loading = signal<boolean>(true);
  const error = signal<string | null>(null);
  const bundle = signal<MovieDetailBundle | null>(null);
  const launchingMpv = signal<boolean>(false);

  async function load(): Promise<void> {
    loading.set(true);
    error.set(null);
    const res = await store.container.detail.loadMovieDetail(props.guid);
    loading.set(false);
    if (!res.ok) {
      error.set(res.error.message);
      return;
    }
    bundle.set(res.value);
  }

  effect(() => {
    untracked(() => {
      void load();
    });
  });

  async function handleToggleFavorite(): Promise<void> {
    const cur = bundle();
    if (!cur) return;
    const next = !cur.detail.isFavorite;
    const res = await store.container.detail.toggleFavorite(cur.detail.guid, next);
    if (!res.ok) {
      store.notify(res.error.message, "error");
      return;
    }
    bundle.set({ ...cur, detail: { ...cur.detail, isFavorite: next } });
    store.notify(next ? "已加入收藏" : "已取消收藏", "success");
  }

  async function handleToggleWatched(): Promise<void> {
    const cur = bundle();
    if (!cur) return;
    const next = !cur.detail.isWatched;
    const res = await store.container.detail.toggleWatched(cur.detail.guid, next);
    if (!res.ok) {
      store.notify(res.error.message, "error");
      return;
    }
    bundle.set({ ...cur, detail: { ...cur.detail, isWatched: next } });
    store.notify(next ? "已标记为已看" : "已标记为未看", "info");
  }

  async function handleExternalMpv(): Promise<void> {
    const cur = bundle();
    if (!cur || launchingMpv()) return;
    launchingMpv.set(true);
    try {
      const playGuid = cur.detail.playItemGuid || cur.detail.guid;
      const sessionRes = await store.container.playback.resolveSession({
        itemGuid: playGuid,
        settings: store.settings(),
      });
      if (!sessionRes.ok) {
        store.notify(sessionRes.error.message, "error");
        return;
      }
      const launchRes = await store.container.playback.launchExternalMpv(
        sessionRes.value,
        sessionRes.value.source.startSeconds,
        store.settings().mpvPath,
      );
      store.notify(launchRes.message, launchRes.launched ? "success" : "error");
    } finally {
      launchingMpv.set(false);
    }
  }

  function handlePlay(): void {
    const cur = bundle();
    if (!cur) return;
    const playGuid = cur.detail.playItemGuid || cur.detail.guid;
    if (store.settings().preferredEngine === "external-mpv") {
      void handleExternalMpv();
      return;
    }
    store.router.push({ name: "player", guid: playGuid });
  }

  return (
    <If when={!loading()} else={<LoadingView message="正在加载影片详情" />}>
      <If
        when={!error() && bundle() !== null}
        else={
          <EmptyView
            title="加载影片详情失败"
            description={error() ?? undefined}
            actionLabel="重试"
            onAction={() => void load()}
          />
        }
      >
        <If when={bundle()}>
          {(b) => {
            const detail = () => b().detail;
            const streams = () => b().streams;
            const cast = () => b().cast;
            const posterUrl = () => store.imageUrl(detail().poster, 460);
            const backdropUrl = () => store.imageUrl(detail().backdrop, 1280);
            const primaryVideo = () => streams()?.videoStreams[0];
            const primaryFile = () => streams()?.files[0];

            return (
              <Scroll style={{ flex: 1 }} contentStyle={{ paddingBottom: 40, gap: 24 }}>
                {/* Backdrop Hero */}
                <View style={{ position: "relative", minHeight: 340 }}>
                  <If when={backdropUrl().length > 0}>
                    <Image
                      src={backdropUrl()}
                      style={{
                        position: "absolute",
                        top: 0,
                        right: 0,
                        bottom: 0,
                        left: 0,
                        objectFit: "cover",
                        opacity: 0.28,
                      }}
                    />
                  </If>

                  <View
                    style={{
                      padding: 28,
                      flexDirection: "row",
                      gap: 28,
                      backgroundColor: "rgba(6, 13, 23, 0.72)",
                    }}
                  >
                    {/* Poster */}
                    <View
                      class="rounded-xl bg-secondary border border-border overflow-hidden"
                      style={{ width: 204, height: 300 }}
                    >
                      <If
                        when={posterUrl().length > 0}
                        else={
                          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 16 }}>
                            <Text class="text-muted-foreground font-semibold">{detail().title}</Text>
                          </View>
                        }
                      >
                        <Image
                          src={posterUrl()}
                          style={{ width: 204, height: 300, objectFit: "cover" }}
                        />
                      </If>
                    </View>

                    {/* Metadata */}
                    <View style={{ flex: 1, gap: 12, justifyContent: "center" }}>
                      <View style={{ gap: 4 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                          <Text class="text-foreground font-bold" style={{ fontSize: 28 }}>
                            {detail().title}
                          </Text>
                          <RatingPill score={detail().voteAverage} />
                        </View>
                        <If when={Boolean(detail().originalTitle && detail().originalTitle !== detail().title)}>
                          <Text class="text-muted-foreground" style={{ fontSize: 14 }}>
                            {detail().originalTitle}
                          </Text>
                        </If>
                      </View>

                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                        <If when={Boolean(detail().releaseDate)}>
                          <TagChip label={(detail().releaseDate ?? "").slice(0, 10)} />
                        </If>
                        <If when={detail().duration > 0}>
                          <TagChip label={formatMinutes(detail().duration)} />
                        </If>
                        <If when={Boolean(detail().contentRating)}>
                          <TagChip label={detail().contentRating ?? ""} />
                        </If>
                        <Each of={detail().genres.slice(0, 6)} key={(g) => g}>
                          {(gid) => <TagChip label={store.genreName(gid())} />}
                        </Each>
                      </View>

                      <If when={Boolean(detail().overview)}>
                        <Text
                          class="text-foreground/90"
                          style={{ fontSize: 14, lineHeight: 22, maxWidth: 780 }}
                        >
                          {detail().overview}
                        </Text>
                      </If>

                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 6 }}>
                        <ActionButton
                          label={
                            detail().watchedTs > 5
                              ? `▶ 继续播放 (${formatDuration(detail().watchedTs)})`
                              : "▶ 立即播放"
                          }
                          disabled={!detail().canPlay}
                          onPress={handlePlay}
                        />
                        <ActionButton
                          label={launchingMpv() ? "正在启动 mpv…" : "外部 mpv 播放"}
                          variant="secondary"
                          busy={launchingMpv()}
                          disabled={!detail().canPlay}
                          onPress={() => void handleExternalMpv()}
                        />
                        <ActionButton
                          label={detail().isFavorite ? "★ 已收藏" : "☆ 收藏"}
                          variant="secondary"
                          onPress={() => void handleToggleFavorite()}
                        />
                        <ActionButton
                          label={detail().isWatched ? "✓ 已看" : "标记已看"}
                          variant="ghost"
                          onPress={() => void handleToggleWatched()}
                        />
                      </View>
                    </View>
                  </View>
                </View>

                {/* Media Stream Technical Info */}
                <If when={Boolean(primaryVideo() || primaryFile())}>
                  <View style={{ paddingHorizontal: 28, gap: 10 }}>
                    <Text class="text-foreground font-bold" style={{ fontSize: 17 }}>
                      媒体流与文件信息
                    </Text>
                    <View class="bg-card border border-border rounded-xl p-4" style={{ gap: 10 }}>
                      <If when={Boolean(primaryFile())}>
                        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 16 }}>
                          <Text class="text-muted-foreground" style={{ fontSize: 13 }}>
                            文件：{primaryFile()?.fileName}
                          </Text>
                          <Text class="text-primary font-medium" style={{ fontSize: 13 }}>
                            {formatBytes(primaryFile()?.sizeBytes ?? 0)}
                          </Text>
                        </View>
                      </If>
                      <If when={Boolean(primaryVideo())}>
                        <Text class="text-foreground/90" style={{ fontSize: 13 }}>
                          视频：{primaryVideo()?.resolutionType} ·{" "}
                          {(primaryVideo()?.codecName ?? "").toUpperCase()} ·{" "}
                          {primaryVideo()?.colorRangeType} · {primaryVideo()?.bitDepth}bit ·{" "}
                          {formatBitrate(primaryVideo()?.bitrate ?? 0)}
                        </Text>
                      </If>
                      <If when={(streams()?.audioStreams.length ?? 0) > 0}>
                        <Text class="text-foreground/90" style={{ fontSize: 13 }}>
                          音轨（{streams()?.audioStreams.length}）：
                          {(streams()?.audioStreams ?? [])
                            .slice(0, 4)
                            .map(
                              (a) =>
                                `${formatLanguage(a.language)} ${a.codecName.toUpperCase()} ${a.channelLayout}`,
                            )
                            .join(" / ")}
                        </Text>
                      </If>
                      <If when={(streams()?.subtitleStreams.length ?? 0) > 0}>
                        <Text class="text-foreground/90" style={{ fontSize: 13 }}>
                          字幕（{streams()?.subtitleStreams.length}）：
                          {(streams()?.subtitleStreams ?? [])
                            .slice(0, 5)
                            .map((s) => `${formatLanguage(s.language)}(${s.format || s.codecName})`)
                            .join(" / ")}
                        </Text>
                      </If>
                    </View>
                  </View>
                </If>

                {/* Cast & Crew */}
                <If when={cast().length > 0}>
                  <View style={{ paddingHorizontal: 28, gap: 12 }}>
                    <Text class="text-foreground font-bold" style={{ fontSize: 17 }}>
                      演职员表
                    </Text>
                    <Scroll horizontal contentStyle={{ flexDirection: "row", gap: 12 }}>
                      <Each of={cast().slice(0, 20)} key={(p) => `${p.personGuid}-${p.job}-${p.role}`}>
                        {(person) => {
                          const avatar = store.imageUrl(person().profilePath, 200);
                          return (
                            <Button
                              class="bg-card border border-border rounded-xl p-2.5 hover:border-primary/60"
                              style={{ width: 122, alignItems: "center", gap: 8 }}
                              onPress={() =>
                                store.router.push({ name: "person", guid: person().personGuid })
                              }
                            >
                              <View
                                class="rounded-full bg-secondary overflow-hidden"
                                style={{ width: 72, height: 72, alignItems: "center", justifyContent: "center" }}
                              >
                                <If
                                  when={avatar.length > 0}
                                  else={
                                    <Text class="text-muted-foreground font-bold" style={{ fontSize: 18 }}>
                                      {person().name.slice(0, 1)}
                                    </Text>
                                  }
                                >
                                  <Image
                                    src={avatar}
                                    style={{ width: 72, height: 72, objectFit: "cover" }}
                                  />
                                </If>
                              </View>
                              <Text class="text-foreground font-semibold" style={{ fontSize: 12, numberOfLines: 1 }}>
                                {person().name}
                              </Text>
                              <Text class="text-muted-foreground" style={{ fontSize: 11, numberOfLines: 1 }}>
                                {person().role || person().job}
                              </Text>
                            </Button>
                          );
                        }}
                      </Each>
                    </Scroll>
                  </View>
                </If>
              </Scroll>
            );
          }}
        </If>
      </If>
    </If>
  );
}
