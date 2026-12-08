import { effect, Scroll, signal, Text, untracked, View } from "nsh";
import type { JSX } from "nsh";
import type { MediaItem } from "../../domain/entities/media";
import { PosterCard } from "../components/PosterCard";
import { ActionButton, EmptyView, LoadingView } from "../components/uiPrimitives";
import { AppStoreContext } from "../state/appStore";

export function FavoritesScreen(): JSX.Element {
  const store = AppStoreContext();
  const items = signal<readonly MediaItem[]>([]);
  const total = signal<number>(0);
  const page = signal<number>(1);
  const loading = signal<boolean>(true);
  const loadingMore = signal<boolean>(false);
  const error = signal<string | null>(null);

  async function loadPage(targetPage: number, append: boolean): Promise<void> {
    if (append) {
      loadingMore.set(true);
    } else {
      loading.set(true);
      error.set(null);
    }
    const res = await store.container.library.browse({
      favoriteOnly: true,
      page: targetPage,
      pageSize: 36,
      sortColumn: "create_time",
      sortType: "DESC",
    });
    loading.set(false);
    loadingMore.set(false);
    if (!res.ok) {
      error.set(res.error.message);
      return;
    }
    total.set(res.value.total);
    page.set(targetPage);
    if (append) {
      items.update((prev) => [...prev, ...res.value.items]);
    } else {
      items.set(res.value.items);
    }
  }

  effect(() => {
    untracked(() => {
      void loadPage(1, false);
    });
  });

  return (
    <Scroll style={{ flex: 1 }} contentStyle={{ padding: 24, gap: 18 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View style={{ gap: 2 }}>
          <Text class="text-foreground font-bold" style={{ fontSize: 22 }}>
            我的收藏
          </Text>
          <Text class="text-muted-foreground" style={{ fontSize: 12 }}>
            共收藏 {total()} 部影视作品
          </Text>
        </View>
        <ActionButton
          label="刷新"
          variant="secondary"
          small
          onPress={() => void loadPage(1, false)}
        />
      </View>

      <If when={!loading()} else={<LoadingView message="正在加载收藏片单" />}>
        <If
          when={!error()}
          else={
            <EmptyView
              title="加载收藏失败"
              description={error() ?? undefined}
              actionLabel="重试"
              onAction={() => void loadPage(1, false)}
            />
          }
        >
          <If
            when={items().length > 0}
            else={
              <EmptyView
                title="收藏夹还是空的"
                description="在任意电影或剧集详情页点击收藏，即可将喜爱的影片保存在这里"
              />
            }
          >
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
              <Each of={items()} key={(item) => item.guid}>
                {(item) => (
                  <PosterCard
                    item={item()}
                    posterUrl={store.imageUrl(item().poster, 340)}
                    onPress={() => store.router.openMediaItem(item().guid, item().type)}
                  />
                )}
              </Each>
            </View>

            <If when={items().length < total()}>
              <View style={{ alignItems: "center", paddingVertical: 16 }}>
                <ActionButton
                  label={loadingMore() ? "加载中…" : "加载更多"}
                  variant="secondary"
                  busy={loadingMore()}
                  onPress={() => void loadPage(page() + 1, true)}
                />
              </View>
            </If>
          </If>
        </If>
      </If>
    </Scroll>
  );
}
