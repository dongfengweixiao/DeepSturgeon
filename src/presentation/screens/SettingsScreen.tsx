import { Scroll, signal, Text, View } from "nsh";
import { Switch } from "nsh/base";
import type { JSX } from "nsh";
import { PLAYBACK_SPEEDS } from "../../domain/entities/playback";
import type { ThemeMode } from "../../domain/entities/settings";
import { ActionButton, TagChip } from "../components/uiPrimitives";
import { AppStoreContext } from "../state/appStore";

function SettingRow(props: {
  title: string;
  description: string;
  control: JSX.Element;
}): JSX.Element {
  return (
    <View
      class="border-b border-border/60 py-3"
      style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16 }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text class="text-foreground font-medium" style={{ fontSize: 14 }}>
          {props.title}
        </Text>
        <Text class="text-muted-foreground" style={{ fontSize: 12 }}>
          {props.description}
        </Text>
      </View>
      {props.control}
    </View>
  );
}

export function SettingsScreen(): JSX.Element {
  const store = AppStoreContext();
  const showLogs = signal<boolean>(false);
  const logPreview = signal<string>("");
  const proxyStatus = () => store.container.proxy.status();
  const logFilePath = () => store.container.logger.logPath();

  function refreshLogs(): void {
    logPreview.set(store.container.logger.tail(80) || "暂无日志记录");
  }

  function setTheme(mode: ThemeMode): void {
    void store.updateSettings({ themeMode: mode });
  }

  return (
    <Scroll style={{ flex: 1 }} contentStyle={{ padding: 28, gap: 22, maxWidth: 860 }}>
      <View style={{ gap: 4 }}>
        <Text class="text-foreground font-bold" style={{ fontSize: 22 }}>
          系统设置
        </Text>
        <Text class="text-muted-foreground" style={{ fontSize: 13 }}>
          潜鲟影视（DeepSturgeon）偏好与解码策略配置
        </Text>
      </View>

      {/* Account */}
      <View class="bg-card border border-border rounded-xl p-5" style={{ gap: 12 }}>
        <Text class="text-foreground font-bold" style={{ fontSize: 16 }}>
          账号与服务器
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
          <View style={{ gap: 4 }}>
            <Text class="text-foreground font-semibold" style={{ fontSize: 15 }}>
              {store.user()?.username ?? "飞牛影视用户"}
              {store.user()?.isAdmin ? "（管理员）" : ""}
            </Text>
            <Text class="text-muted-foreground" style={{ fontSize: 12 }}>
              服务器地址：{store.session()?.baseUrl ?? "未连接"}
              {store.session()?.isRelay ? " · 中继模式" : " · 直连模式"}
            </Text>
          </View>
          <ActionButton
            label="退出登录"
            variant="danger"
            small
            onPress={() => void store.logout()}
          />
        </View>
      </View>

      {/* Appearance */}
      <View class="bg-card border border-border rounded-xl p-5" style={{ gap: 12 }}>
        <Text class="text-foreground font-bold" style={{ fontSize: 16 }}>
          外观主题
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TagChip
            label="深海暗色"
            selected={store.settings().themeMode === "dark"}
            onPress={() => setTheme("dark")}
          />
          <TagChip
            label="浅色模式"
            selected={store.settings().themeMode === "light"}
            onPress={() => setTheme("light")}
          />
          <TagChip
            label="跟随系统"
            selected={store.settings().themeMode === "system"}
            onPress={() => setTheme("system")}
          />
        </View>
      </View>

      {/* Playback options */}
      <View class="bg-card border border-border rounded-xl p-5" style={{ gap: 6 }}>
        <Text class="text-foreground font-bold" style={{ fontSize: 16, marginBottom: 6 }}>
          解码与播放策略
        </Text>

        <SettingRow
          title="原画质优先使用直链播放"
          description="绕过服务端转码直接拉取原文件流；若格式不兼容将自动尝试回退至 HLS"
          control={
            <Switch
              checked={store.settings().preferDirectLink}
              trackClass="w-10 h-6 rounded-full bg-secondary checked:bg-primary p-0.5"
              thumbClass="w-5 h-5 rounded-full bg-foreground checked:translate-x-4"
              onChange={(e) => void store.updateSettings({ preferDirectLink: e.checked })}
            />
          }
        />

        <SettingRow
          title="强制 H.264 转码"
          description="当设备不支持 HEVC / AV1 硬解时开启，请求服务端转码为 H.264"
          control={
            <Switch
              checked={store.settings().forceH264}
              trackClass="w-10 h-6 rounded-full bg-secondary checked:bg-primary p-0.5"
              thumbClass="w-5 h-5 rounded-full bg-foreground checked:translate-x-4"
              onChange={(e) => void store.updateSettings({ forceH264: e.checked })}
            />
          }
        />

        <SettingRow
          title="强制 SDR 色调映射"
          description="将 HDR / 杜比视界片源由服务端映射为 SDR 输出，避免非 HDR 屏幕泛灰"
          control={
            <Switch
              checked={store.settings().forceSdr}
              trackClass="w-10 h-6 rounded-full bg-secondary checked:bg-primary p-0.5"
              thumbClass="w-5 h-5 rounded-full bg-foreground checked:translate-x-4"
              onChange={(e) => void store.updateSettings({ forceSdr: e.checked })}
            />
          }
        />

        <SettingRow
          title="剧集自动连播下一集"
          description="当前分集播放完毕后自动切换至下一集"
          control={
            <Switch
              checked={store.settings().autoPlayNextEpisode}
              trackClass="w-10 h-6 rounded-full bg-secondary checked:bg-primary p-0.5"
              thumbClass="w-5 h-5 rounded-full bg-foreground checked:translate-x-4"
              onChange={(e) => void store.updateSettings({ autoPlayNextEpisode: e.checked })}
            />
          }
        />

        <View style={{ paddingTop: 10, gap: 8 }}>
          <Text class="text-foreground font-medium" style={{ fontSize: 13 }}>
            默认播放倍速
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            <Each of={PLAYBACK_SPEEDS} key={(s) => s}>
              {(rate) => (
                <TagChip
                  label={`${rate()}x`}
                  selected={store.settings().defaultPlaybackRate === rate()}
                  onPress={() => void store.updateSettings({ defaultPlaybackRate: rate() })}
                />
              )}
            </Each>
          </View>
        </View>
      </View>

      {/* Diagnostics */}
      <View class="bg-card border border-border rounded-xl p-5" style={{ gap: 6 }}>
        <Text class="text-foreground font-bold" style={{ fontSize: 16 }}>
          运行时诊断
        </Text>
        <Text class="text-muted-foreground" style={{ fontSize: 12 }}>
          播放内核（nsh-erika）：
          {store.container.embeddedEngine.isErikaAvailable()
            ? "已就绪（零拷贝 dma-buf / D3D11 + VA-API 硬解 + libass 字幕）"
            : "当前平台不可用（仅支持 Linux / Windows）"}
        </Text>
        <Text class="text-muted-foreground" style={{ fontSize: 12 }}>
          Rust 本地鉴权代理（127.0.0.1）：
          {proxyStatus().running ? `运行中 · 端口 ${proxyStatus().port}` : "待机（登录后自动激活）"}
        </Text>
        <Text class="text-muted-foreground" style={{ fontSize: 12 }}>
          运行日志文件：{logFilePath() || "未初始化"}
        </Text>
        <Text class="text-muted-foreground" style={{ fontSize: 12 }}>
          架构：Clean Architecture（Domain / Application / Infrastructure / Presentation + Rust nshm）
        </Text>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
          <ActionButton
            label={showLogs() ? "隐藏日志" : "查看近期日志"}
            variant="secondary"
            small
            onPress={() => {
              const next = !showLogs();
              showLogs.set(next);
              if (next) refreshLogs();
            }}
          />
          <If when={showLogs()}>
            <ActionButton
              label="刷新日志"
              variant="ghost"
              small
              onPress={refreshLogs}
            />
          </If>
        </View>
        <If when={showLogs()}>
          <View
            class="bg-background border border-border rounded-lg p-3"
            style={{ marginTop: 6, maxHeight: 280 }}
          >
            <Scroll style={{ flex: 1 }}>
              <Text class="text-muted-foreground" style={{ fontSize: 11 }}>
                {logPreview()}
              </Text>
            </Scroll>
          </View>
        </If>
      </View>
    </Scroll>
  );
}
