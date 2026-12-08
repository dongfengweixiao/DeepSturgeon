import type {
  PlaybackEngineDescriptor,
  PlaybackEngineId,
} from "../../domain/entities/playback";
import type {
  ExternalPlayerPort,
  PlayerEngineRegistryPort,
} from "../../domain/services/ports";

export class PlayerEngineRegistry implements PlayerEngineRegistryPort {
  constructor(private readonly externalPlayer: ExternalPlayerPort) {}

  listEngines(mpvPath?: string): readonly PlaybackEngineDescriptor[] {
    const mpv = this.externalPlayer.detectMpv(mpvPath);
    return [
      {
        id: "native-video",
        label: "NSH 原生播放器",
        description: "内置 GTK4 / GStreamer 原生渲染，结合本地鉴权代理实现直链与 HLS 无缝播放",
        available: true,
      },
      {
        id: "external-mpv",
        label: "外部 mpv 播放器",
        description: mpv.available
          ? `检测到本地 mpv（${mpv.version}），支持 GPU 硬解、HDR/杜比视界与 PGS/ASS 全格式字幕`
          : "未在 PATH 或指定路径检测到 mpv，可安装 mpv 后一键唤起",
        available: mpv.available,
        reason: mpv.available ? undefined : "未检测到 mpv 可执行文件",
      },
      {
        id: "libmpv-nshm",
        label: "内置 libmpv 扩展（预留）",
        description: "面向下一阶段通过 Rust nshm + nsh-gpu 嵌入 libmpv 的架构扩展位",
        available: false,
        reason: "架构接口已就绪，计划于二期接入",
      },
    ];
  }

  getEngine(id: PlaybackEngineId, mpvPath?: string): PlaybackEngineDescriptor {
    const engines = this.listEngines(mpvPath);
    return engines.find((e) => e.id === id) ?? engines[0]!;
  }
}
