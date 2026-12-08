import { Scroll, Text, View } from "nsh";
import { Button } from "nsh/base";
import type { JSX } from "nsh";
import { AppStoreContext } from "../state/appStore";

function NavItem(props: {
  label: string;
  badge?: string;
  active: boolean;
  onPress: () => void;
}): JSX.Element {
  return (
    <Button
      selected={props.active}
      class={
        props.active
          ? "px-3 py-2.5 rounded-lg bg-accent flex-row items-center justify-between"
          : "px-3 py-2.5 rounded-lg hover:bg-secondary/80 flex-row items-center justify-between"
      }
      onPress={props.onPress}
    >
      <Text
        class={props.active ? "text-primary font-semibold" : "text-foreground/90 font-medium"}
        style={{ fontSize: 14 }}
        numberOfLines={1}
      >
        {props.label}
      </Text>
      <If when={Boolean(props.badge)}>
        <Text class="text-muted-foreground" style={{ fontSize: 11 }}>
          {props.badge}
        </Text>
      </If>
    </Button>
  );
}

export function SidebarNav(): JSX.Element {
  const store = AppStoreContext();
  const route = store.router.current;

  return (
    <View
      class="bg-card border-r border-border"
      style={{ width: 224, paddingVertical: 16, paddingHorizontal: 12, gap: 14 }}
    >
      {/* Brand header */}
      <View style={{ paddingHorizontal: 8, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View
            class="bg-primary rounded-lg items-center justify-center"
            style={{ width: 28, height: 28 }}
          >
            <Text class="text-primary-foreground font-bold" style={{ fontSize: 15 }}>
              鲟
            </Text>
          </View>
          <View>
            <Text class="text-foreground font-bold" style={{ fontSize: 16 }}>
              潜鲟影视
            </Text>
            <Text class="text-muted-foreground" style={{ fontSize: 10 }}>
              DeepSturgeon
            </Text>
          </View>
        </View>
      </View>

      {/* Main navigation */}
      <Scroll style={{ flex: 1 }} contentStyle={{ gap: 4 }}>
        <Text
          class="text-muted-foreground font-semibold"
          style={{ fontSize: 11, paddingHorizontal: 10, paddingVertical: 4 }}
        >
          发现与浏览
        </Text>
        <NavItem
          label="首页"
          active={route().name === "home"}
          onPress={() => store.router.reset({ name: "home" })}
        />
        <NavItem
          label="电影"
          active={route().name === "library" && (route() as { category?: string }).category === "movie"}
          onPress={() =>
            store.router.reset({ name: "library", category: "movie", title: "电影" })
          }
        />
        <NavItem
          label="剧集"
          active={route().name === "library" && (route() as { category?: string }).category === "tv"}
          onPress={() =>
            store.router.reset({ name: "library", category: "tv", title: "剧集" })
          }
        />
        <NavItem
          label="我的收藏"
          active={route().name === "favorites"}
          onPress={() => store.router.reset({ name: "favorites" })}
        />
        <NavItem
          label="搜索"
          active={route().name === "search"}
          onPress={() => store.router.reset({ name: "search" })}
        />

        <If when={store.libraries().length > 0}>
          <View style={{ marginTop: 12, gap: 4 }}>
            <Text
              class="text-muted-foreground font-semibold"
              style={{ fontSize: 11, paddingHorizontal: 10, paddingVertical: 4 }}
            >
              我的媒体库
            </Text>
            <Each of={store.libraries()} key={(lib) => lib.guid}>
              {(lib) => (
                <NavItem
                  label={lib().title}
                  active={
                    route().name === "library" &&
                    (route() as { guid?: string }).guid === lib().guid
                  }
                  onPress={() =>
                    store.router.reset({
                      name: "library",
                      guid: lib().guid,
                      title: lib().title,
                    })
                  }
                />
              )}
            </Each>
          </View>
        </If>
      </Scroll>

      {/* Footer user + settings */}
      <View class="border-t border-border" style={{ paddingTop: 10, gap: 6 }}>
        <NavItem
          label="系统设置"
          active={route().name === "settings"}
          onPress={() => store.router.reset({ name: "settings" })}
        />
        <View
          class="bg-secondary/70 rounded-lg px-3 py-2"
          style={{ gap: 2 }}
        >
          <Text class="text-foreground font-medium" style={{ fontSize: 12 }} numberOfLines={1}>
            {store.user()?.username ?? "飞牛用户"}
          </Text>
          <Text class="text-muted-foreground" style={{ fontSize: 10 }} numberOfLines={1}>
            {store.session()?.baseUrl ?? ""}
          </Text>
        </View>
      </View>
    </View>
  );
}
