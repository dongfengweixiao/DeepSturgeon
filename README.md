# 潜鲟影视（DeepSturgeon）

> 下潜至深水之静，面向飞牛影视（fnOS TV）的跨平台原生桌面客户端。
> 基于长桥 [Native Shell (NSH)](https://github.com/longbridge/nsh)（TSX + Rust `nshm` 混合模式）与**整洁架构（Clean Architecture）**重构，重点优化 Linux（GTK 4 + GStreamer / 外部 mpv）下的稳定性、启动速度与原生交互体验。

---

## 声明

本项目为飞牛 OS 爱好者开发的第三方影视客户端，与飞牛影视官方无关。

---

## 整洁架构设计

项目严格遵循依赖倒置原则（内层不依赖外层）：

```text
DeepSturgeon/
├── nsh.json                        # NSH 应用配置、深海主题设计 Token 与 Rust nshm 依赖
├── App.tsx                         # 组合根与桌面窗口挂载
├── App.test.tsx                    # NSH 无头 UI 与原生桥接集成测试
├── ext/
│   └── app-native/                 # Rust nshm 原生扩展 Crate
│       ├── Cargo.toml
│       └── src/
│           ├── lib.rs              # #[native_module("app-native")] 导出注册
│           ├── auth.rs             # FnAuth：飞牛 Authx MD5 签名与 IP 哈希
│           ├── crypto.rs           # PasswordVault：AES-256-GCM + HKDF-SHA256 加密与内存零化
│           ├── proxy.rs            # MediaProxy：127.0.0.1 本地鉴权代理（Range 206 + HLS 重写）
│           └── launcher.rs         # ExternalPlayer：本地 mpv 探测与分离启动
└── src/
    ├── domain/                     # 领域层（纯 TypeScript，零框架/IO 依赖）
    │   ├── entities/               # MediaItem / MediaDetail / PlaybackSession / AuthSession / AppSettings
    │   ├── errors/                 # DomainError & Result<T>
    │   ├── repositories/           # 仓储抽象接口
    │   └── services/               # 原生能力与播放器引擎端口定义
    ├── application/                # 应用层（用例编排与依赖注入容器）
    │   ├── container.ts            # DI 组合容器
    │   └── usecases/               # Auth / Home / Library / Detail / Playback / Settings 用例
    ├── infrastructure/             # 基础设施层（具体适配实现）
    │   ├── config/                 # 飞牛 API 端点与常量
    │   ├── mappers/                # DTO -> Domain 映射器
    │   ├── native/                 # Rust nshm 端口适配器
    │   ├── network/                # FnHttpClient（fetch + Authx 签名 + 重试 + 错误规整）
    │   ├── player/                 # 播放器引擎注册表（NSH 原生 / 外部 mpv / 预留 libmpv nshm 位）
    │   ├── repositories/           # 仓储实现与内存 TTL LRU 缓存
    │   └── storage/                # NSH Storage 键值存储适配
    └── presentation/               # 表现层（NSH 响应式 Signal + TSX 界面）
        ├── router/                 # 栈式声明路由
        ├── state/                  # 全局响应式 AppStore
        ├── components/             # 深海设计系统组件与海报卡片
        └── screens/                # 登录、首页、媒体库、搜索、收藏、电影/剧集/演职员详情、播放器、设置
```

---

## 核心特性（首期闭环）

- **Linux GTK 4 原生渲染**：基于长桥 NSH 框架，告别 Flutter Linux 窗口/输入法/渲染顽疾。
- **双模式登录与安全凭证库**：支持 NAS 直连（HTTP/HTTPS）与 FN ID 中继登录；记住密码采用 Rust `AES-256-GCM + HKDF-SHA256` 认证加密与内存零化。
- **Rust 本地鉴权流媒体代理**：后台按需监听 `127.0.0.1:<随机端口>`（带随机会话密钥），自动为 `<Image>`、`<Video>` 注入 `Authorization` / `Cookie` 请求头，完整支持 HTTP 206 `Range` 拖动和 `.m3u8` 播放列表重写。
- **抽象播放内核**：
  - 默认内置 **NSH 原生 `<Video>`**（Linux 下使用 GStreamer），支持原画直链播放与失败自动回退 HLS 转码、倍速、清晰度切换、进度定时同步、剧集连播与全套快捷键（`Space` / `←` / `→` / `M` / `F` / `Esc`）。
  - 支持一键唤起本地 **外部 `mpv` 播放器**（自动传递鉴权头、片名与续播进度）。
  - 架构层已预留 **`libmpv-nshm`** 嵌入式扩展位，方便二期通过 Rust `nshm` + `nsh-gpu` 深度接入。

---

## 开发与运行

### 环境依赖（Linux）

- [NSH CLI](https://nsh.dev/)（`curl -fsSL https://nsh.dev/install.sh | sh`）
- Rust 工具链（`cargo` / `rustc`）
- GTK 4（≥ 4.14）与 GStreamer 运行时（Arch Linux：`gtk4`、`gstreamer`、`gst-plugins-good`、`gst-plugins-bad`、`gst-libav`）
- 可选：`mpv`（用于外部播放器硬解）

### 常用命令

```bash
# 类型检查 + Rust 扩展检查
nsh check .

# 运行 Rust 单元测试 + NSH 无头集成测试
nsh test .

# 启动 Linux 原生开发窗口（支持热重载）
nsh run .

# 构建发布产物
nsh build . --release
```
