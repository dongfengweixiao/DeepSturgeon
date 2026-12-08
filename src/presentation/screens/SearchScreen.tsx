import { effect, Scroll, signal, Text, untracked, View } from "nsh";
import { Input } from "nsh/base";
import type { JSX } from "nsh";
import type { MediaItem } from "../../domain/entities/media";
import { PosterCard } from "../components/PosterCard";
import { ActionButton, EmptyView, LoadingView } from "../components/uiPrimitives";
import { AppStoreContext } from "../state/appStore";

export function SearchScreen(props: { initialQuery?: string }): JSX.Element {
  const store = AppStoreContext();

  const query = signal<string>(props.initialQuery ?? "");
  const results = signal<readonly MediaItem[]>([]);
  const loading = signal<boolean>(false);
  const searched = signal<boolean>(false);
  const error = signal<string | null>(null);

  async function runSearch(keyword?: string): Promise<void> {
    const q = (keyword ?? query()).trim();
    if (!q) {
      results.set([]);
      searched.set(false);
      return;
    }
    loading.set(true);
    error.set(null);
    searched.set(true);
    const res = await store.container.library.search(q);
    loading.set(false);
    if (!res.ok) {
      error.set(res.error.message);
      return;
    }
    results.set(res.value);
  }

  effect(() => {
    if (props.initialQuery && props.initialQuery.trim()) {
      const initial = props.initialQuery;
      untracked(() => {
        void runSearch(initial);
      });
    }
  });

  return (
    <Scroll style={{ flex: 1 }} contentStyle={{ padding: 24, gap: 20 }}>
      <View style={{ gap: 6 }}>
        <Text class="text-foreground font-bold" style={{ fontSize: 22 }}>
          全局搜索
        </Text>
        <Text class="text-muted-foreground" style={{ fontSize: 13 }}>
          搜索电影、剧集、视频或演职员名称
        </Text>
      </View>

      <View style={{ flexDirection: "row", gap: 10, maxWidth: 640 }}>
        <Input
          class="bg-card text-foreground border border-border rounded-lg px-3.5 py-2.5"
          style={{ flex: 1, fontSize: 14 }}
          value={query()}
          placeholder="输入片名、演员或关键词，按回车搜索…"
          autoFocus
          onChange={(e) => query.set(e.value)}
          onSubmit={() => void runSearch()}
          testID="search-query-input"
        />
        <ActionButton
          label="搜索"
          busy={loading()}
          onPress={() => void runSearch()}
          testID="search-submit-button"
        />
      </View>

      <If when={!loading()} else={<LoadingView message="正在检索片库…" />}>
        <If
          when={!error()}
          else={
            <EmptyView
              title="搜索出错"
              description={error() ?? undefined}
              actionLabel="重试"
              onAction={() => void runSearch()}
            />
          }
        >
          <If
            when={searched()}
            else={
              <EmptyView
                title="输入关键词开始探索"
                description="支持中文片名、原名与演员检索"
              />
            }
          >
            <If
              when={results().length > 0}
              else={
                <EmptyView
                  title={`未找到与“${query()}”相关的结果`}
                  description="请尝试更简短或不同的关键词"
                />
              }
            >
              <Text class="text-muted-foreground" style={{ fontSize: 13 }}>
                共找到 {results().length} 条匹配结果
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                <Each of={results()} key={(item) => item.guid}>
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
          </If>
        </If>
      </If>
    </Scroll>
  );
}
