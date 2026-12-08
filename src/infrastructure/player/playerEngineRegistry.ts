import type {
  PlaybackEngineDescriptor,
  PlaybackEngineId,
} from "../../domain/entities/playback";
import type {
  EmbeddedVideoEnginePort,
  ExternalPlayerPort,
  PlayerEngineRegistryPort,
} from "../../domain/services/ports";

export class PlayerEngineRegistry implements PlayerEngineRegistryPort {
  constructor(
    private readonly embeddedEngine: EmbeddedVideoEnginePort,
    private readonly externalPlayer: ExternalPlayerPort,
  ) {}

  listEngines(mpvPath?: string): readonly PlaybackEngineDescriptor[] {
    const erikaAvailable = this.embeddedEngine.isErikaAvailable();
    const mpv = this.externalPlayer.detectMpv(mpvPath);
    return [
      {
        id: "erika-native",
        label: "潜鲟 Erika 硬解内核（推荐）",
        description: erikaAvailable
          ? "基于 nsh-erika (FFmpeg + VA-API/D3D11 + 零拷贝 dma-buf + libass 字幕)，直链高码率、多音轨与内嵌字幕开箱即用"
          : "当前平台暂未提供 nsh-erika 原生渲染通道，已自动回退至系统原生播放器",
        available: erikaAvailable,
        reason: erikaAvailable ? undefined : "仅支持 Linux / Windows",
      },
      {
        id: "external-mpv",
        label: "外部 mpv 播放器",
        description: mpv.available
          ? `检测到本地 mpv（${mpv.version}），支持独立窗口 GPU 硬解、HDR/杜比视界与全格式字幕`
          : "未在 PATH 或指定路径检测到 mpv，可安装 mpv 后一键唤起",
        available: mpv.available,
        reason: mpv.available ? undefined : "未检测到 mpv 可执行文件",
      },
      {
        id: "native-video",
        label: "NSH 系统原生 <Video>",
        description: "系统内置媒体控件（macOS / iOS 推荐；Linux 需安装 gvfs 支持 HTTP 流）",
        available: true,
      },
    ];
  }

  getEngine(id: PlaybackEngineId, mpvPath?: string): PlaybackEngineDescriptor {
    const engines = this.listEngines(mpvPath);
    return engines.find((e) => e.id === id) ?? engines[0]!;
  }
}
