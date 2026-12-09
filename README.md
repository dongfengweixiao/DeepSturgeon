# 潜鲟影视（DeepSturgeon）

> 下潜至深水之静，面向飞牛影视（fnOS TV）的跨平台原生桌面客户端。
> 基于长桥 [Native Shell (NSH)](https://github.com/longbridge/nsh)（TSX + Rust `nshm` 混合模式）与**整洁架构（Clean Architecture）**构建，以 [`nsh-erika`](https://github.com/KOPZWMZ/nsh_erika) 作为唯一内置硬件解码播放内核，重点优化 Linux（GTK 4 + Vulkan 零拷贝 `dma-buf` / VA-API + `libass`）下的画质、稳定性与原生体验。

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
├── scripts/
│   └── prepare-linux-deps.sh       # 幂等构建 Linux 侧补丁版 libass 与 wgpu-hal 前置依赖
├── ext/
│   └── app-native/                 # Rust nshm 原生扩展 Crate
│       ├── Cargo.toml
│       └── src/
│           ├── lib.rs              # #[native_module("app-native")] 与 #[native_components] 注册
│           ├── auth.rs             # FnAuth：飞牛 Authx MD5 签名与 IP 哈希
│           ├── crypto.rs           # PasswordVault：AES-256-GCM + HKDF-SHA256 加密与内存零化
│           ├── erika_view.rs       # ErikaEngine & ErikaPlayerView：nsh-erika 零拷贝硬解播放器桥接
│           ├── logger.rs           # AppLogger：结构化文件日志与 Rust log 桥接
│           └── proxy.rs            # MediaProxy：127.0.0.1 本地鉴权代理（海报 / Range 206 / HLS 重写）
└── src/
    ├── domain/                     # 领域层（纯 TypeScript，零框架/IO 依赖）
    │   ├── entities/               # MediaItem / MediaDetail / PlaybackSession / AuthSession / AppSettings
    │   ├── errors/                 # DomainError & Result<T>
    │   ├── repositories/           # 仓储抽象接口
    │   └── services/               # 原生能力端口定义
    ├── application/                # 应用层（用例编排与依赖注入容器）
    │   ├── container.ts            # DI 组合容器
    │   └── usecases/               # Auth / Home / Library / Detail / Playback / Settings 用例
    ├── infrastructure/             # 基础设施层（具体适配实现）
    │   ├── config/                 # 飞牛 API 端点与常量
    │   ├── mappers/                # DTO -> Domain 映射器
    │   ├── native/                 # Rust nshm 端口适配器
    │   ├── network/                # FnHttpClient（fetch + Authx 签名 + 重试 + 错误规整）
    │   ├── repositories/           # 仓储实现与内存 TTL LRU 缓存
    │   └── storage/                # NSH Storage 键值存储适配
    └── presentation/               # 表现层（NSH 响应式 Signal + TSX 界面）
        ├── router/                 # 栈式声明路由
        ├── state/                  # 全局响应式 AppStore
        ├── components/             # 深海设计系统组件与海报卡片
        └── screens/                # 登录、首页、媒体库、搜索、收藏、电影/剧集/演职员详情、播放器、设置
```

---

## 核心特性

- **Linux GTK 4 原生渲染**：基于长桥 NSH 框架，轻量快速、原生输入与窗口管理。
- **双模式登录与安全凭证库**：支持 NAS 直连（HTTP/HTTPS）与 FN ID 中继登录；记住密码采用 Rust `AES-256-GCM + HKDF-SHA256` 认证加密与内存零化。
- **单一硬件解码播放内核（`nsh-erika` / `liberika`）**：
  - Linux 下通过 FFmpeg + VA-API 硬件解码、Vulkan 线性 `dma-buf` 零拷贝直出 `GdkDmabufTexture`，Windows 下走 D3D11 共享纹理。
  - 原画直链直接附带鉴权头走 `HttpRangeSource` 预读流式播放，支持内置 `libass` 字幕与多音轨实时切换、倍速、清晰度切换、进度定时同步、剧集连播与全套快捷键（`Space` / `←` / `→` / `M` / `F` / `Esc`）。
- **Rust 本地鉴权代理与结构化日志**：
  - `MediaProxy` 按需监听 `127.0.0.1:<随机端口>`，为海报图与 HLS `.m3u8` 播放列表透明注入 `Authorization` / `Cookie`。
  - `AppLogger` 统一落盘 Rust 与 TSX 运行日志至 `~/.local/share/io.deepsturgeon.cinema/deepsturgeon.log`，支持在「设置 → 运行时诊断」中查看。

---

## 开发与运行

### 环境依赖（Linux）

- [NSH CLI](https://nsh.dev/)（`curl -fsSL https://nsh.dev/install.sh | sh`）
- Rust 工具链（`cargo` / `rustc`）
- GTK 4（≥ 4.14）、Vulkan、PulseAudio、FFmpeg、FreeType/HarfBuzz/FriBidi/Fontconfig 开发包与 `meson` / `ninja` / `patch`

### 首次准备与常用命令

```bash
# 1. Linux 首次构建前准备补丁版 libass 与 wgpu-hal（生成 .vendor/ 与 .cargo/config.toml，不入 Git）
bash scripts/prepare-linux-deps.sh

# 2. 类型检查 + Rust 扩展检查
nsh check .

# 3. 运行 Rust 单元测试 + NSH 无头集成测试
nsh test .

# 4. 启动 Linux 原生开发窗口（支持热重载）
nsh run .

# 5. 构建发布产物
nsh build . --release
```
