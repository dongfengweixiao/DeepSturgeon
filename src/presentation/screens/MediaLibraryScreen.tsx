import { effect, Scroll, signal, Text, untracked, View } from "nsh";
import type { JSX } from "nsh";
import type {
  BrowseQuery,
  LibraryFilterOptions,
  MediaItem,
} from "../../domain/entities/media";
import { PosterCard } from "../components/PosterCard";
import { ActionButton, EmptyView, LoadingView, TagChip } from "../components/uiPrimitives";
import { AppStoreContext } from "../state/appStore";

export function MediaLibraryScreen(props: {
  guid?: string;
  title?: string;
  category?: string;
}): JSX.Element {
  const store = AppStoreContext();

  const items = signal<readonly MediaItem[]>([]);
  const total = signal<number>(0);
  const page = signal<number>(1);
  const libraryTitle = signal<string>(props.title ?? "媒体库");
  const loading = signal<boolean>(true);
  const loadingMore = signal<boolean>(false);
  const error = signal<string | null>(null);

  const sortColumn = signal<BrowseQuery["sortColumn"]>("create_time");
  const sortType = signal<BrowseQuery["sortType"]>("DESC");
  const selectedGenre = signal<number | undefined>(undefined);
  const selectedResolution = signal<string | undefined>(undefined);
  const selectedWatched = signal<"0" | "1" | undefined>(undefined);
  const filterOptions = signal<LibraryFilterOptions | null>(null);

  async function loadPage(targetPage: number, append: boolean): Promise<void> {
    if (append) {
      loadingMore.set(true);
    } else {
      loading.set(true);
      error.set(null);
    }

    const res = await store.container.library.browse({
      ancestorGuid: props.guid,
      category: props.category,
      page: targetPage,
      pageSize: 36,
      sortColumn: sortColumn(),
      sortType: sortType(),
      genreId: selectedGenre(),
      resolution: selectedResolution(),
      watched: selectedWatched(),
    });

    loading.set(false);
    loadingMore.set(false);

    if (!res.ok) {
      error.set(res.error.message);
      return;
    }

    if (res.value.libraryName && !props.title) {
      libraryTitle.set(res.value.libraryName);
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
    void store.container.library
      .getFilterOptions({
        ancestorGuid: props.guid,
        isFavorite: false,
        type: props.category,
      })
      .then((res) => {
        if (res.ok) filterOptions.set(res.value);
      });
  });

  effect(() => {
    // Track reactive filter changes only; prevent loadPage from tracking internal state signals.
    sortColumn();
    sortType();
    selectedGenre();
    selectedResolution();
    selectedWatched();
    untracked(() => {
      void loadPage(1, false);
    });
  });

  const hasMore = () => items().length < total();

  return (
    <Scroll style={{ flex: 1 }} contentStyle={{ padding: 24, gap: 18 }}>
      {/* Header */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View style={{ gap: 2 }}>
          <Text class="text-foreground font-bold" style={{ fontSize: 22 }}>
            {libraryTitle()}
          </Text>
          <Text class="text-muted-foreground" style={{ fontSize: 12 }}>
            共 {total()} 部作品 · 当前已加载 {items().length} 部
          </Text>
        </View>
        <ActionButton
          label="重置筛选"
          variant="ghost"
          small
          onPress={() => {
            sortColumn.set("create_time");
            sortType.set("DESC");
            selectedGenre.set(undefined);
            selectedResolution.set(undefined);
            selectedWatched.set(undefined);
          }}
        />
      </View>

      {/* Filter & Sort Panel */}
      <View class="bg-card border border-border rounded-xl p-4" style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <Text class="text-muted-foreground font-medium" style={{ fontSize: 12 }}>
            排序：
          </Text>
          <TagChip
            label="入库时间"
            selected={sortColumn() === "create_time"}
            onPress={() => sortColumn.set("create_time")}
          />
          <TagChip
            label="上映日期"
            selected={sortColumn() === "air_date"}
            onPress={() => sortColumn.set("air_date")}
          />
          <TagChip
            label="评分"
            selected={sortColumn() === "vote_average"}
            onPress={() => sortColumn.set("vote_average")}
          />
          <TagChip
            label="标题"
            selected={sortColumn() === "title"}
            onPress={() => sortColumn.set("title")}
          />
          <TagChip
            label={sortType() === "DESC" ? "↓ 降序" : "↑ 升序"}
            selected
            onPress={() => sortType.set(sortType() === "DESC" ? "ASC" : "DESC")}
          />
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <Text class="text-muted-foreground font-medium" style={{ fontSize: 12 }}>
            状态：
          </Text>
          <TagChip
            label="全部"
            selected={selectedWatched() === undefined}
            onPress={() => selectedWatched.set(undefined)}
          />
          <TagChip
            label="未看"
            selected={selectedWatched() === "0"}
            onPress={() => selectedWatched.set("0")}
          />
          <TagChip
            label="已看"
            selected={selectedWatched() === "1"}
            onPress={() => selectedWatched.set("1")}
          />

          <If when={(filterOptions()?.resolutions.length ?? 0) > 0}>
            <Text class="text-muted-foreground font-medium" style={{ fontSize: 12, marginLeft: 8 }}>
              清晰度：
            </Text>
            <TagChip
              label="全部"
              selected={selectedResolution() === undefined}
              onPress={() => selectedResolution.set(undefined)}
            />
            <Each of={(filterOptions()?.resolutions ?? []).slice(0, 6)} key={(r) => r}>
              {(res) => (
                <TagChip
                  label={res()}
                  selected={selectedResolution() === res()}
                  onPress={() =>
                    selectedResolution.set(selectedResolution() === res() ? undefined : res())
                  }
                />
              )}
            </Each>
          </If>
        </View>

        <If when={(filterOptions()?.genres.length ?? 0) > 0}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
            <Text class="text-muted-foreground font-medium" style={{ fontSize: 12 }}>
              类型：
            </Text>
            <TagChip
              label="全部"
              selected={selectedGenre() === undefined}
              onPress={() => selectedGenre.set(undefined)}
            />
            <Each of={(filterOptions()?.genres ?? []).slice(0, 14)} key={(g) => g}>
              {(genreId) => (
                <TagChip
                  label={store.genreName(genreId())}
                  selected={selectedGenre() === genreId()}
                  onPress={() =>
                    selectedGenre.set(selectedGenre() === genreId() ? undefined : genreId())
                  }
                />
              )}
            </Each>
          </View>
        </If>
      </View>

      {/* Results grid */}
      <If when={!loading()} else={<LoadingView message="正在检索媒体库内容" />}>
        <If
          when={!error()}
          else={
            <EmptyView
              title="媒体库加载失败"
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
                title="没有匹配的影视作品"
                description="尝试放宽筛选条件或切换媒体库"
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

            <If when={hasMore()}>
              <View style={{ alignItems: "center", paddingVertical: 16 }}>
                <ActionButton
                  label={loadingMore() ? "加载中…" : `加载更多（还有 ${total() - items().length} 部）`}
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
