import { effect, Scroll, signal, Text, View } from "nsh";
import { Button, Switch } from "nsh/base";
import type { JSX } from "nsh";
import type { LoginHistoryEntry, LoginMode } from "../../domain/entities/auth";
import { ActionButton, FieldInput, TagChip } from "../components/uiPrimitives";
import { AppStoreContext } from "../state/appStore";

export function LoginScreen(): JSX.Element {
  const store = AppStoreContext();

  const mode = signal<LoginMode>("nas");
  const host = signal<string>("");
  const port = signal<string>("5666");
  const fnId = signal<string>("");
  const isHttps = signal<boolean>(false);
  const username = signal<string>("");
  const password = signal<string>("");
  const rememberPassword = signal<boolean>(true);
  const submitting = signal<boolean>(false);
  const errorMessage = signal<string | null>(null);
  const history = signal<readonly LoginHistoryEntry[]>([]);

  effect(() => {
    void store.container.auth.getLoginHistory().then((entries) => {
      history.set(entries);
    });
  });

  async function handleSubmit(): Promise<void> {
    if (submitting()) return;
    errorMessage.set(null);
    submitting.set(true);
    try {
      const parsedPort = Number(port().trim());
      const res = await store.container.auth.login({
        mode: mode(),
        host: host(),
        port: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 0,
        fnId: fnId(),
        isHttps: isHttps(),
        username: username(),
        password: password(),
        rememberPassword: rememberPassword(),
      });
      if (!res.ok) {
        errorMessage.set(res.error.message);
        return;
      }
      store.notify(`欢迎潜入深海影院，${res.value.user?.username ?? username()}`, "success");
      store.setAuthenticated(res.value.session, res.value.user);
    } finally {
      submitting.set(false);
    }
  }

  async function applyHistoryEntry(entry: LoginHistoryEntry): Promise<void> {
    mode.set(entry.mode);
    host.set(entry.host);
    port.set(entry.port > 0 ? String(entry.port) : "");
    fnId.set(entry.fnId);
    isHttps.set(entry.isHttps);
    username.set(entry.username);
    rememberPassword.set(entry.rememberPassword);
    errorMessage.set(null);
    const decrypted = await store.container.auth.decryptHistoryPassword(entry);
    if (decrypted !== null) {
      password.set(decrypted);
    } else {
      password.set("");
      if (entry.rememberPassword) {
        store.notify("历史密码校验未通过，已自动清除，请重新输入", "info");
        history.set(await store.container.auth.getLoginHistory());
      }
    }
  }

  async function removeHistory(id: string): Promise<void> {
    const next = await store.container.auth.deleteHistoryEntry(id);
    history.set(next);
  }

  return (
    <View class="bg-background" style={{ flex: 1, flexDirection: "row" }}>
      {/* Left deep-ocean hero column */}
      <View
        class="bg-card border-r border-border"
        style={{
          flex: 1,
          padding: 48,
          justifyContent: "space-between",
        }}
      >
        <View style={{ gap: 20 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View
              class="bg-primary rounded-2xl items-center justify-center"
              style={{ width: 48, height: 48 }}
            >
              <Text class="text-primary-foreground font-bold" style={{ fontSize: 24 }}>
                鲟
              </Text>
            </View>
            <View>
              <Text class="text-foreground font-bold" style={{ fontSize: 26 }}>
                潜鲟影视
              </Text>
              <Text class="text-primary font-medium" style={{ fontSize: 13 }}>
                DeepSturgeon · 原生跨平台飞牛影视客户端
              </Text>
            </View>
          </View>

          <Text class="text-muted-foreground" style={{ fontSize: 15, lineHeight: 24 }}>
            下潜至深水之静，以长桥 NSH + Rust 原生引擎重铸 Linux 与全平台观影体验。告别卡顿与冗余运行时，畅享原画直链与本地安全存储。
          </Text>

          <View style={{ gap: 12, marginTop: 12 }}>
            <View class="bg-secondary/60 border border-border rounded-xl p-4" style={{ gap: 4 }}>
              <Text class="text-foreground font-semibold" style={{ fontSize: 14 }}>
                GTK 4 原生渲染 · 整洁架构
              </Text>
              <Text class="text-muted-foreground" style={{ fontSize: 12 }}>
                基于 NSH + Rust nshm 原生扩展，Linux 桌面丝滑流畅、内存轻盈。
              </Text>
            </View>
            <View class="bg-secondary/60 border border-border rounded-xl p-4" style={{ gap: 4 }}>
              <Text class="text-foreground font-semibold" style={{ fontSize: 14 }}>
                AES-256-GCM 凭证保险库
              </Text>
              <Text class="text-muted-foreground" style={{ fontSize: 12 }}>
                Rust 侧 HKDF-SHA256 密钥派生与内存零化保护，登录历史密文防篡改。
              </Text>
            </View>
            <View class="bg-secondary/60 border border-border rounded-xl p-4" style={{ gap: 4 }}>
              <Text class="text-foreground font-semibold" style={{ fontSize: 14 }}>
                Erika 零拷贝硬解 · 原画直链
              </Text>
              <Text class="text-muted-foreground" style={{ fontSize: 12 }}>
                内置 nsh-erika（Vulkan dma-buf + VA-API 硬解 + libass 字幕），支持直链多音轨与实时切换。
              </Text>
            </View>
          </View>
        </View>

        <Text class="text-muted-foreground" style={{ fontSize: 11 }}>
          第三方飞牛影视客户端 · 与飞牛官方无关 · Clean Architecture Edition
        </Text>
      </View>

      {/* Right login form */}
      <Scroll
        style={{ flex: 1 }}
        contentStyle={{
          padding: 48,
          justifyContent: "center",
          gap: 20,
          maxWidth: 520,
        }}
      >
        <View style={{ gap: 6 }}>
          <Text class="text-foreground font-bold" style={{ fontSize: 22 }}>
            连接到飞牛影视
          </Text>
          <Text class="text-muted-foreground" style={{ fontSize: 13 }}>
            支持局域网 / 公网 NAS 直连，或通过 FN ID 中继登录
          </Text>
        </View>

        {/* Login mode switcher */}
        <View style={{ flexDirection: "row", gap: 10 }}>
          <TagChip
            label="NAS 地址直连"
            selected={mode() === "nas"}
            onPress={() => mode.set("nas")}
          />
          <TagChip
            label="FN ID 中继登录"
            selected={mode() === "fnid"}
            onPress={() => mode.set("fnid")}
          />
        </View>

        <If
          when={mode() === "nas"}
          else={
            <FieldInput
              label="FN ID 或飞牛连接地址"
              value={fnId()}
              placeholder="例如：myfnid 或 https://5ddd.com/myfnid"
              onChange={(v) => fnId.set(v)}
              testID="login-fnid-input"
            />
          }
        >
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 3 }}>
                <FieldInput
                  label="服务器地址（IP 或域名）"
                  value={host()}
                  placeholder="例如：192.168.1.100 或 nas.example.com"
                  onChange={(v) => host.set(v)}
                  testID="login-host-input"
                />
              </View>
              <View style={{ flex: 1 }}>
                <FieldInput
                  label="端口"
                  value={port()}
                  placeholder="5666"
                  onChange={(v) => port.set(v)}
                  testID="login-port-input"
                />
              </View>
            </View>

            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text class="text-muted-foreground" style={{ fontSize: 13 }}>
                使用 HTTPS 安全连接
              </Text>
              <Switch
                checked={isHttps()}
                trackClass="w-10 h-6 rounded-full bg-secondary checked:bg-primary p-0.5"
                thumbClass="w-5 h-5 rounded-full bg-foreground checked:translate-x-4"
                onChange={(e) => isHttps.set(e.checked)}
              />
            </View>
          </View>
        </If>

        <FieldInput
          label="用户名"
          value={username()}
          placeholder="请输入飞牛账号"
          onChange={(v) => username.set(v)}
          testID="login-username-input"
        />

        <FieldInput
          label="密码"
          value={password()}
          placeholder="请输入密码"
          masked
          onChange={(v) => password.set(v)}
          onSubmit={() => void handleSubmit()}
          testID="login-password-input"
        />

        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text class="text-muted-foreground" style={{ fontSize: 13 }}>
            记住密码（AES-256-GCM 加密存储）
          </Text>
          <Switch
            checked={rememberPassword()}
            trackClass="w-10 h-6 rounded-full bg-secondary checked:bg-primary p-0.5"
            thumbClass="w-5 h-5 rounded-full bg-foreground checked:translate-x-4"
            onChange={(e) => rememberPassword.set(e.checked)}
          />
        </View>

        <If when={Boolean(errorMessage())}>
          <View
            class="rounded-lg p-3 border"
            style={{
              backgroundColor: "rgba(244, 63, 94, 0.14)",
              borderColor: "rgba(244, 63, 94, 0.45)",
            }}
          >
            <Text style={{ color: "#FDA4AF", fontSize: 13 }}>
              {errorMessage()}
            </Text>
          </View>
        </If>

        <ActionButton
          label={submitting() ? "正在连接飞牛影视…" : "立即登录"}
          busy={submitting()}
          onPress={() => void handleSubmit()}
          testID="login-submit-button"
        />

        {/* Login History */}
        <If when={history().length > 0}>
          <View class="border-t border-border" style={{ paddingTop: 16, gap: 10 }}>
            <Text class="text-muted-foreground font-semibold" style={{ fontSize: 12 }}>
              最近登录记录（点击快速填充）
            </Text>
            <Each of={history()} key={(item) => item.id}>
              {(entry) => (
                <View
                  class="bg-card border border-border rounded-lg px-3 py-2.5 flex-row items-center justify-between"
                  style={{ gap: 8 }}
                >
                  <Button
                    style={{ flex: 1, gap: 2 }}
                    onPress={() => void applyHistoryEntry(entry())}
                  >
                    <Text class="text-foreground font-medium" style={{ fontSize: 13, numberOfLines: 1 }}>
                      {entry().username} ·{" "}
                      {entry().mode === "fnid"
                        ? `FN ID: ${entry().fnId}`
                        : `${entry().isHttps ? "https" : "http"}://${entry().host}${entry().port > 0 ? `:${entry().port}` : ""}`}
                    </Text>
                    <Text class="text-muted-foreground" style={{ fontSize: 11 }}>
                      {entry().rememberPassword ? "已加密记住密码" : "仅记住账号"}
                    </Text>
                  </Button>
                  <ActionButton
                    label="删除"
                    variant="ghost"
                    small
                    onPress={() => void removeHistory(entry().id)}
                  />
                </View>
              )}
            </Each>
          </View>
        </If>
      </Scroll>
    </View>
  );
}
