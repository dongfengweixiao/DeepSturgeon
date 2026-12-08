import { ErikaEngine, FnAuth, MediaProxy, PasswordVault } from "app-native";
import { expect, open, test } from "nsh/test";
import { normalizeBaseUrl } from "./src/application/usecases/authUseCases";
import { PlayerEngineRegistry } from "./src/infrastructure/player/playerEngineRegistry";
import { formatBitrate, formatBytes, formatDuration } from "./src/presentation/utils/formatters";

test("renders DeepSturgeon login screen and switches login mode", async () => {
  const app = await open("./App.tsx");
  const texts = app.texts();
  expect(texts).toContain("潜鲟影视");
  expect(texts).toContain("连接到飞牛影视");
  expect(texts).toContain("立即登录");

  await app.press("FN ID 中继登录");
  expect(app.texts()).toContain("FN ID 或飞牛连接地址");
});

test("validates empty credentials on login submit", async () => {
  const app = await open("./App.tsx");
  await app.press("立即登录");
  expect(app.texts()).toContain("请输入用户名");
});

test("Rust nshm bridge: FnAuth, PasswordVault, and MediaProxy", async () => {
  expect(FnAuth.md5Hex("hello")).toBe("5d41402abc4b2a76b9719d911017c592");

  const authx = FnAuth.buildAuthx("/v/api/v1/login", null, '{"username":"demo"}');
  expect(authx).toContain("nonce=");
  expect(authx).toContain("&timestamp=");
  expect(authx).toContain("&sign=");

  const cipher = PasswordVault.encrypt("DeepSturgeon@2026");
  expect(cipher.length).toBeGreaterThan(20);
  expect(PasswordVault.decrypt(cipher)).toBe("DeepSturgeon@2026");
  expect(PasswordVault.decrypt(`${cipher}tampered`)).toBeNull();

  const port = MediaProxy.configure("http://127.0.0.1:5666", "tok", "Trim-MC-token=tok");
  expect(port).toBeGreaterThan(0);
  const proxiedImg = MediaProxy.imageUrl("posters/cover.jpg", 360);
  expect(proxiedImg).toContain(`http://127.0.0.1:${port}/p/`);
  expect(proxiedImg).toContain("&w=360");
  MediaProxy.clear();

  expect(typeof ErikaEngine.available()).toBe("boolean");
  expect(ErikaEngine.available()).toBe(true);

  const registry = new PlayerEngineRegistry(
    { isErikaAvailable: () => true },
    {
      detectMpv: () => ({ available: true, version: "mpv 0.41.0" }),
      launchMpv: () => ({ launched: true, message: "ok" }),
    },
  );
  const engines = registry.listEngines();
  expect(engines[0]?.id).toBe("erika-native");
  expect(engines[0]?.available).toBe(true);
});

test("application URL normalization and formatters", async () => {
  const nas = normalizeBaseUrl({
    mode: "nas",
    host: "192.168.1.8",
    port: 5666,
    fnId: "",
    isHttps: false,
  });
  expect(nas.baseUrl).toBe("http://192.168.1.8:5666");
  expect(nas.isRelay).toBe(false);

  const fnid = normalizeBaseUrl({
    mode: "fnid",
    host: "",
    port: 0,
    fnId: "myhome",
    isHttps: true,
  });
  expect(fnid.baseUrl).toBe("https://5ddd.com/myhome");
  expect(fnid.isRelay).toBe(true);

  expect(formatDuration(3665)).toBe("1:01:05");
  expect(formatBytes(1024 * 1024 * 1024)).toBe("1.00 GB");
  expect(formatBitrate(12_500_000)).toBe("12.5 Mbps");
});
