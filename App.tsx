import { effect, ErrorBoundary, mount, Text, View } from "nsh";
import { Window } from "nsh/desktop";
import type { JSX } from "nsh";
import { createAppContainer } from "./src/application/container";
import { LoadingView, ToastBanner } from "./src/presentation/components/uiPrimitives";
import { LoginScreen } from "./src/presentation/screens/LoginScreen";
import { MainShell } from "./src/presentation/screens/MainShell";
import { PlayerScreen } from "./src/presentation/screens/PlayerScreen";
import { AppStore, AppStoreContext } from "./src/presentation/state/appStore";

function DeepSturgeonRoot(): JSX.Element {
  const store = new AppStore(createAppContainer());

  effect(() => {
    void store.bootstrap();
  });

  function renderCurrentRoute(): JSX.Element {
    if (!store.booted()) {
      return <LoadingView message="正在恢复潜鲟影视会话…" />;
    }
    const r = store.router.current();
    if (r.name === "login") {
      return <LoginScreen />;
    }
    if (r.name === "player") {
      return (
        <PlayerScreen
          guid={r.guid}
          mediaGuid={r.mediaGuid}
          audioGuid={r.audioGuid}
          subtitleGuid={r.subtitleGuid}
        />
      );
    }
    return <MainShell />;
  }

  return (
    <AppStoreContext.Provider value={store}>
      <ErrorBoundary
        fallback={(error, reset) => (
          <View
            class="bg-background"
            style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 12 }}
          >
            <Text class="text-foreground font-bold" style={{ fontSize: 18 }}>
              潜鲟影视遇到未预期异常
            </Text>
            <Text class="text-muted-foreground" style={{ fontSize: 13 }}>
              {error instanceof Error ? error.message : String(error)}
            </Text>
            <View
              class="bg-primary px-4 py-2 rounded-lg"
              onPress={reset}
            >
              <Text class="text-primary-foreground font-semibold">重试恢复</Text>
            </View>
          </View>
        )}
      >
        <View
          class="bg-background"
          style={{
            flex: 1,
            position: "relative",
            paddingTop: "env(safe-area-inset-top)",
            paddingRight: "env(safe-area-inset-right)",
            paddingBottom: "env(safe-area-inset-bottom)",
            paddingLeft: "env(safe-area-inset-left)",
          }}
        >
          {renderCurrentRoute()}
          <ToastBanner toast={store.toast()} />
        </View>
      </ErrorBoundary>
    </AppStoreContext.Provider>
  );
}

mount(() => (
  <Window
    id="main"
    title="潜鲟影视 · DeepSturgeon"
    defaultSize={{ width: 1280, height: 820 }}
    minSize={{ width: 920, height: 620 }}
    defaultPosition="center"
    restoreBounds
  >
    {DeepSturgeonRoot}
  </Window>
));
