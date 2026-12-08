import { effect, Image, Scroll, signal, Text, untracked, View } from "nsh";
import type { JSX } from "nsh";
import type { PersonDetailBundle } from "../../application/usecases/detailUseCases";
import { PosterCard } from "../components/PosterCard";
import { EmptyView, LoadingView } from "../components/uiPrimitives";
import { AppStoreContext } from "../state/appStore";

export function PersonDetailScreen(props: { guid: string }): JSX.Element {
  const store = AppStoreContext();
  const loading = signal<boolean>(true);
  const error = signal<string | null>(null);
  const bundle = signal<PersonDetailBundle | null>(null);

  async function load(): Promise<void> {
    loading.set(true);
    error.set(null);
    const res = await store.container.detail.loadPersonDetail(props.guid);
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

  return (
    <If when={!loading()} else={<LoadingView message="正在加载演职员资料" />}>
      <If
        when={!error() && bundle() !== null}
        else={
          <EmptyView
            title="加载演职员信息失败"
            description={error() ?? undefined}
            actionLabel="重试"
            onAction={() => void load()}
          />
        }
      >
        <If when={bundle()}>
          {(b) => {
            const avatar = () => store.imageUrl(b().person.profilePath, 300);
            return (
              <Scroll style={{ flex: 1 }} contentStyle={{ padding: 28, gap: 24 }}>
                <View class="bg-card border border-border rounded-xl p-6" style={{ flexDirection: "row", gap: 24 }}>
                  <View
                    class="rounded-full bg-secondary overflow-hidden"
                    style={{ width: 120, height: 120, alignItems: "center", justifyContent: "center" }}
                  >
                    <If
                      when={avatar().length > 0}
                      else={
                        <Text class="text-muted-foreground font-bold" style={{ fontSize: 32 }}>
                          {b().person.name.slice(0, 1)}
                        </Text>
                      }
                    >
                      <Image src={avatar()} style={{ width: 120, height: 120, objectFit: "cover" }} />
                    </If>
                  </View>

                  <View style={{ flex: 1, gap: 8, justifyContent: "center" }}>
                    <Text class="text-foreground font-bold" style={{ fontSize: 24 }}>
                      {b().person.name}
                    </Text>
                    <If when={Boolean(b().person.originalName && b().person.originalName !== b().person.name)}>
                      <Text class="text-muted-foreground" style={{ fontSize: 13 }}>
                        {b().person.originalName}
                      </Text>
                    </If>
                    <If when={Boolean(b().person.biography)}>
                      <Text class="text-foreground/90" style={{ fontSize: 13, lineHeight: 21 }}>
                        {b().person.biography}
                      </Text>
                    </If>
                  </View>
                </View>

                <If when={b().actedWorks.length > 0}>
                  <View style={{ gap: 12 }}>
                    <Text class="text-foreground font-bold" style={{ fontSize: 17 }}>
                      参演作品（{b().actedWorks.length}）
                    </Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                      <Each of={b().actedWorks} key={(item) => item.guid}>
                        {(item) => (
                          <PosterCard
                            item={item()}
                            posterUrl={store.imageUrl(item().poster, 340)}
                            onPress={() => store.router.openMediaItem(item().guid, item().type)}
                          />
                        )}
                      </Each>
                    </View>
                  </View>
                </If>

                <If when={b().directedWorks.length > 0}>
                  <View style={{ gap: 12 }}>
                    <Text class="text-foreground font-bold" style={{ fontSize: 17 }}>
                      执导作品（{b().directedWorks.length}）
                    </Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                      <Each of={b().directedWorks} key={(item) => item.guid}>
                        {(item) => (
                          <PosterCard
                            item={item()}
                            posterUrl={store.imageUrl(item().poster, 340)}
                            onPress={() => store.router.openMediaItem(item().guid, item().type)}
                          />
                        )}
                      </Each>
                    </View>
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
