import { effect, Image, Scroll, signal, Text, untracked, View } from "nsh";
import { Button } from "nsh/base";
import type { JSX } from "nsh";
import type { HomeDashboardData } from "../../application/usecases/homeUseCases";
import { ContinueWatchingCard, PosterCard } from "../components/PosterCard";
import { ActionButton, EmptyView, LoadingView } from "../components/uiPrimitives";
import { AppStoreContext } from "../state/appStore";

export function HomeScreen(): JSX.Element {
  const store = AppStoreContext();
  const loading = signal<boolean>(true);
  const error = signal<string | null>(null);
  const dashboard = signal<HomeDashboardData | null>(null);

  async function load(): Promise<void> {
    loading.set(true);
    error.set(null);
    const res = await store.container.home.loadDashboard();
    loading.set(false);
    if (!res.ok) {
      error.set(res.error.message);
      return;
    }
    dashboard.set(res.value);
    store.libraries.set(res.value.libraries);
  }

  effect(() => {
    untracked(() => {
      void load();
    });
  });

  return (
    <If
      when={!loading() || dashboard() !== null}
      else={<LoadingView message="正在获取继续观看与媒体库内容" />}
    >
      <If
        when={!error() || dashboard() !== null}
        else={
          <EmptyView
            title="加载首页失败"
            description={error() ?? undefined}
            actionLabel="重新加载"
            onAction={() => void load()}
          />
        }
      >
        <Scroll style={{ flex: 1 }} contentStyle={{ padding: 24, gap: 28 }}>
          {/* Hero greeting bar */}
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ gap: 4 }}>
              <Text class="text-foreground font-bold" style={{ fontSize: 22 }}>
                深海影库
              </Text>
              <Text class="text-muted-foreground" style={{ fontSize: 13 }}>
                已连接 {store.session()?.baseUrl ?? ""} · 共 {dashboard()?.libraries.length ?? 0} 个媒体库
              </Text>
            </View>
            <ActionButton
              label={loading() ? "刷新中…" : "刷新首页"}
              variant="secondary"
              small
              busy={loading()}
              onPress={() => void load()}
            />
          </View>

          {/* Continue watching section */}
          <If when={(dashboard()?.continueWatching.length ?? 0) > 0}>
            <View style={{ gap: 12 }}>
              <Text class="text-foreground font-bold" style={{ fontSize: 17 }}>
                继续观看
              </Text>
              <Scroll horizontal contentStyle={{ flexDirection: "row", gap: 10 }}>
                <Each
                  of={dashboard()?.continueWatching ?? []}
                  key={(item) => item.guid}
                >
                  {(item) => (
                    <ContinueWatchingCard
                      item={item()}
                      posterUrl={store.imageUrl(item().poster, 460)}
                      onPress={() =>
                        store.router.push({ name: "player", guid: item().guid })
                      }
                    />
                  )}
                </Each>
              </Scroll>
            </View>
          </If>

          {/* Media Libraries strip */}
          <If when={(dashboard()?.libraries.length ?? 0) > 0}>
            <View style={{ gap: 12 }}>
              <Text class="text-foreground font-bold" style={{ fontSize: 17 }}>
                我的媒体库
              </Text>
              <Scroll horizontal contentStyle={{ flexDirection: "row", gap: 12 }}>
                <Each of={dashboard()?.libraries ?? []} key={(lib) => lib.guid}>
                  {(lib) => {
                    const cover = store.imageUrl(lib().posters[0], 420);
                    return (
                      <Button
                        class="bg-card border border-border rounded-xl overflow-hidden hover:border-primary/70"
                        style={{ width: 210, height: 118, position: "relative" }}
                        onPress={() =>
                          store.router.push({
                            name: "library",
                            guid: lib().guid,
                            title: lib().title,
                          })
                        }
                      >
                        <If when={cover.length > 0}>
                          <Image
                            src={cover}
                            style={{ width: 210, height: 118, objectFit: "cover", opacity: 0.45 }}
                          />
                        </If>
                        <View
                          style={{
                            position: "absolute",
                            top: 0,
                            right: 0,
                            bottom: 0,
                            left: 0,
                            padding: 14,
                            justifyContent: "flex-end",
                            backgroundColor: "rgba(6, 13, 23, 0.55)",
                            gap: 2,
                          }}
                        >
                          <Text class="text-foreground font-bold" style={{ fontSize: 16, numberOfLines: 1 }}>
                            {lib().title}
                          </Text>
                          <Text class="text-primary" style={{ fontSize: 11 }}>
                            点击浏览媒体库 →
                          </Text>
                        </View>
                      </Button>
                    );
                  }}
                </Each>
              </Scroll>
            </View>
          </If>

          {/* Recently Added */}
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text class="text-foreground font-bold" style={{ fontSize: 17 }}>
                最近入库
              </Text>
              <ActionButton
                label="查看全部电影"
                variant="ghost"
                small
                onPress={() =>
                  store.router.push({ name: "library", category: "movie", title: "电影" })
                }
              />
            </View>

            <If
              when={(dashboard()?.recentItems.length ?? 0) > 0}
              else={
                <EmptyView
                  title="暂无最近入库内容"
                  description="请先在飞牛影视服务端添加媒体库并完成刮削"
                />
              }
            >
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                <Each of={dashboard()?.recentItems ?? []} key={(item) => item.guid}>
                  {(item) => (
                    <PosterCard
                      item={item()}
                      posterUrl={store.imageUrl(item().poster, 340)}
                      onPress={() => store.router.openMediaItem(item().guid, item().type)}
                    />
                  )}
                </Each>
              </View>
            </If>
          </View>
        </Scroll>
      </If>
    </If>
  );
}
