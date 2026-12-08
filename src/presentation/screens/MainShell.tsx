import { signal, Text, View } from "nsh";
import { Input } from "nsh/base";
import type { JSX } from "nsh";
import { SidebarNav } from "../components/SidebarNav";
import { ActionButton } from "../components/uiPrimitives";
import { AppStoreContext } from "../state/appStore";
import { FavoritesScreen } from "./FavoritesScreen";
import { HomeScreen } from "./HomeScreen";
import { MediaLibraryScreen } from "./MediaLibraryScreen";
import { MovieDetailScreen } from "./MovieDetailScreen";
import { PersonDetailScreen } from "./PersonDetailScreen";
import { SearchScreen } from "./SearchScreen";
import { SettingsScreen } from "./SettingsScreen";
import { TvDetailScreen } from "./TvDetailScreen";

export function MainShell(): JSX.Element {
  const store = AppStoreContext();
  const route = store.router.current;
  const quickSearch = signal<string>("");

  function submitQuickSearch(): void {
    const q = quickSearch().trim();
    if (!q) return;
    store.router.push({ name: "search", initialQuery: q });
    quickSearch.set("");
  }

  function renderContent(): JSX.Element {
    const r = route();
    switch (r.name) {
      case "home":
        return <HomeScreen />;
      case "library":
        return (
          <MediaLibraryScreen
            guid={r.guid}
            title={r.title}
            category={r.category}
          />
        );
      case "search":
        return <SearchScreen initialQuery={r.initialQuery} />;
      case "favorites":
        return <FavoritesScreen />;
      case "movie":
        return <MovieDetailScreen guid={r.guid} />;
      case "tv":
        return <TvDetailScreen guid={r.guid} />;
      case "person":
        return <PersonDetailScreen guid={r.guid} />;
      case "settings":
        return <SettingsScreen />;
      default:
        return <HomeScreen />;
    }
  }

  return (
    <View class="bg-background" style={{ flex: 1, flexDirection: "row" }}>
      <SidebarNav />

      <View style={{ flex: 1 }}>
        {/* Top bar */}
        <View
          class="bg-card/80 border-b border-border"
          style={{
            height: 54,
            paddingHorizontal: 20,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <If when={store.router.canGoBack()}>
              <ActionButton
                label="← 返回"
                variant="ghost"
                small
                onPress={() => store.router.back()}
              />
            </If>
            <Text class="text-muted-foreground font-medium" style={{ fontSize: 13 }}>
              潜鲟影视 · DeepSturgeon
            </Text>
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, width: 320 }}>
            <Input
              class="bg-secondary/80 text-foreground border border-border rounded-lg px-3 py-1.5"
              style={{ flex: 1, fontSize: 13 }}
              value={quickSearch()}
              placeholder="快速搜索影片或演员…"
              onChange={(e) => quickSearch.set(e.value)}
              onSubmit={submitQuickSearch}
            />
            <ActionButton label="搜" variant="secondary" small onPress={submitQuickSearch} />
          </View>
        </View>

        {/* Active page content */}
        <View style={{ flex: 1 }}>{renderContent()}</View>
      </View>
    </View>
  );
}
