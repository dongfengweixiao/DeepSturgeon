import { effect, Image, Scroll, signal, Text, untracked, View } from "nsh";
import { Button } from "nsh/base";
import type { JSX } from "nsh";
import type { TvDetailBundle } from "../../application/usecases/detailUseCases";
import type { EpisodeItem } from "../../domain/entities/media";
import {
  ActionButton,
  EmptyView,
  LoadingView,
  RatingPill,
  TagChip,
} from "../components/uiPrimitives";
import { AppStoreContext } from "../state/appStore";
import { formatDuration } from "../utils/formatters";

export function TvDetailScreen(props: { guid: string }): JSX.Element {
  const store = AppStoreContext();
  const loading = signal<boolean>(true);
  const loadingEpisodes = signal<boolean>(false);
  const error = signal<string | null>(null);
  const bundle = signal<TvDetailBundle | null>(null);
  const activeSeasonGuid = signal<string | null>(null);
  const episodes = signal<readonly EpisodeItem[]>([]);

  async function load(): Promise<void> {
    loading.set(true);
    error.set(null);
    const res = await store.container.detail.loadTvDetail(props.guid);
    loading.set(false);
    if (!res.ok) {
      error.set(res.error.message);
      return;
    }
    bundle.set(res.value);
    activeSeasonGuid.set(res.value.initialSeasonGuid);
    episodes.set(res.value.episodes);
  }

  effect(() => {
    untracked(() => {
      void load();
    });
  });

  async function selectSeason(seasonGuid: string): Promise<void> {
    if (activeSeasonGuid() === seasonGuid) return;
    activeSeasonGuid.set(seasonGuid);
    loadingEpisodes.set(true);
    const res = await store.container.detail.loadSeasonEpisodes(seasonGuid);
    loadingEpisodes.set(false);
    if (res.ok) {
      episodes.set(res.value);
    } else {
      store.notify(res.error.message, "error");
    }
  }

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
    store.notify(next ? "已收藏该剧集" : "已取消收藏", "success");
  }

  async function playEpisode(ep: EpisodeItem): Promise<void> {
    if (store.settings().preferredEngine === "external-mpv") {
      const sessionRes = await store.container.playback.resolveSession({
        itemGuid: ep.guid,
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
      return;
    }
    store.router.push({ name: "player", guid: ep.guid });
  }

  return (
    <If when={!loading()} else={<LoadingView message="正在加载剧集与分集列表" />}>
      <If
        when={!error() && bundle() !== null}
        else={
          <EmptyView
            title="加载剧集详情失败"
            description={error() ?? undefined}
            actionLabel="重试"
            onAction={() => void load()}
          />
        }
      >
        <If when={bundle()}>
          {(b) => {
            const detail = () => b().detail;
            const seasons = () => b().seasons;
            const cast = () => b().cast;
            const posterUrl = () => store.imageUrl(detail().poster, 460);
            const backdropUrl = () => store.imageUrl(detail().backdrop, 1280);

            return (
              <Scroll style={{ flex: 1 }} contentStyle={{ paddingBottom: 40, gap: 24 }}>
                {/* Hero */}
                <View style={{ position: "relative", minHeight: 320 }}>
                  <If when={backdropUrl().length > 0}>
                    <Image
                      src={backdropUrl()}
                      style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, objectFit: "cover", opacity: 0.28 }}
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
                    <View
                      class="rounded-xl bg-secondary border border-border overflow-hidden"
                      style={{ width: 196, height: 288 }}
                    >
                      <If
                        when={posterUrl().length > 0}
                        else={
                          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 14 }}>
                            <Text class="text-muted-foreground font-semibold">{detail().title}</Text>
                          </View>
                        }
                      >
                        <Image
                          src={posterUrl()}
                          style={{ width: 196, height: 288, objectFit: "cover" }}
                        />
                      </If>
                    </View>

                    <View style={{ flex: 1, gap: 12, justifyContent: "center" }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                        <Text class="text-foreground font-bold" style={{ fontSize: 28 }}>
                          {detail().title}
                        </Text>
                        <RatingPill score={detail().voteAverage} />
                      </View>

                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                        <If when={seasons().length > 0}>
                          <TagChip label={`共 ${seasons().length} 季`} />
                        </If>
                        <If when={Boolean(detail().releaseDate || detail().airDate)}>
                          <TagChip label={(detail().releaseDate || detail().airDate || "").slice(0, 10)} />
                        </If>
                        <Each of={detail().genres.slice(0, 6)} key={(g) => g}>
                          {(gid) => <TagChip label={store.genreName(gid())} />}
                        </Each>
                      </View>

                      <If when={Boolean(detail().overview)}>
                        <Text class="text-foreground/90" style={{ fontSize: 14, lineHeight: 22, maxWidth: 780 }}>
                          {detail().overview}
                        </Text>
                      </If>

                      <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
                        <If when={episodes().length > 0}>
                          <ActionButton
                            label={`▶ 播放第 ${episodes()[0]?.episodeNumber ?? 1} 集`}
                            onPress={() => {
                              const first = episodes()[0];
                              if (first) void playEpisode(first);
                            }}
                          />
                        </If>
                        <ActionButton
                          label={detail().isFavorite ? "★ 已收藏" : "☆ 收藏"}
                          variant="secondary"
                          onPress={() => void handleToggleFavorite()}
                        />
                      </View>
                    </View>
                  </View>
                </View>

                {/* Season tabs + Episodes */}
                <View style={{ paddingHorizontal: 28, gap: 14 }}>
                  <If when={seasons().length > 0}>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      <Each of={seasons()} key={(s) => s.guid}>
                        {(season) => (
                          <TagChip
                            label={`${season().title || `第 ${season().seasonNumber} 季`} (${season().episodeCount}集)`}
                            selected={activeSeasonGuid() === season().guid}
                            onPress={() => void selectSeason(season().guid)}
                          />
                        )}
                      </Each>
                    </View>
                  </If>

                  <Text class="text-foreground font-bold" style={{ fontSize: 17 }}>
                    分集列表（{episodes().length}）
                  </Text>

                  <If when={!loadingEpisodes()} else={<LoadingView message="正在切换季列表…" />}>
                    <If
                      when={episodes().length > 0}
                      else={<EmptyView title="当前季暂无可播放分集" />}
                    >
                      <View style={{ gap: 10 }}>
                        <Each of={episodes()} key={(ep) => ep.guid}>
                          {(ep) => {
                            const thumb = store.imageUrl(ep().poster, 320);
                            return (
                              <Button
                                class="bg-card border border-border rounded-xl p-3 flex-row items-center hover:border-primary/70"
                                style={{ gap: 14 }}
                                onPress={() => void playEpisode(ep())}
                              >
                                <View
                                  class="rounded-lg bg-secondary overflow-hidden"
                                  style={{ width: 164, height: 94 }}
                                >
                                  <If
                                    when={thumb.length > 0}
                                    else={
                                      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                                        <Text class="text-primary font-bold" style={{ fontSize: 16 }}>
                                          E{String(ep().episodeNumber).padStart(2, "0")}
                                        </Text>
                                      </View>
                                    }
                                  >
                                    <Image
                                      src={thumb}
                                      style={{ width: 164, height: 94, objectFit: "cover" }}
                                    />
                                  </If>
                                </View>

                                <View style={{ flex: 1, gap: 4 }}>
                                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                                    <Text class="text-primary font-bold" style={{ fontSize: 13 }}>
                                      第 {ep().episodeNumber} 集
                                    </Text>
                                    <Text class="text-foreground font-semibold" style={{ fontSize: 15, numberOfLines: 1 }}>
                                      {ep().title}
                                    </Text>
                                    <If when={ep().isWatched}>
                                      <View
                                        class="px-1.5 py-0.5 rounded"
                                        style={{ backgroundColor: "rgba(16, 185, 129, 0.2)" }}
                                      >
                                        <Text style={{ color: "#34D399", fontSize: 10, fontWeight: "700" }}>
                                          已看
                                        </Text>
                                      </View>
                                    </If>
                                  </View>

                                  <If when={Boolean(ep().overview)}>
                                    <Text class="text-muted-foreground" style={{ fontSize: 12, numberOfLines: 2 }}>
                                      {ep().overview}
                                    </Text>
                                  </If>

                                  <Text class="text-muted-foreground" style={{ fontSize: 11 }}>
                                    {ep().durationSeconds > 0
                                      ? `时长 ${formatDuration(ep().durationSeconds)}`
                                      : ep().fileName}
                                    {ep().watchedSeconds > 5
                                      ? ` · 上次观看到 ${formatDuration(ep().watchedSeconds)}`
                                      : ""}
                                  </Text>
                                </View>

                                <Text class="text-primary font-semibold" style={{ fontSize: 13 }}>
                                  ▶ 播放
                                </Text>
                              </Button>
                            );
                          }}
                        </Each>
                      </View>
                    </If>
                  </If>
                </View>

                {/* Cast */}
                <If when={cast().length > 0}>
                  <View style={{ paddingHorizontal: 28, gap: 12 }}>
                    <Text class="text-foreground font-bold" style={{ fontSize: 17 }}>
                      演职员表
                    </Text>
                    <Scroll horizontal contentStyle={{ flexDirection: "row", gap: 12 }}>
                      <Each of={cast().slice(0, 18)} key={(p) => `${p.personGuid}-${p.job}`}>
                        {(person) => (
                          <Button
                            class="bg-card border border-border rounded-xl p-2.5 hover:border-primary/60"
                            style={{ width: 116, alignItems: "center", gap: 6 }}
                            onPress={() =>
                              store.router.push({ name: "person", guid: person().personGuid })
                            }
                          >
                            <Text class="text-foreground font-semibold" style={{ fontSize: 12, numberOfLines: 1 }}>
                              {person().name}
                            </Text>
                            <Text class="text-muted-foreground" style={{ fontSize: 11, numberOfLines: 1 }}>
                              {person().role || person().job}
                            </Text>
                          </Button>
                        )}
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
