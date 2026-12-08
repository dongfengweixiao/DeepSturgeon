import type {
  ContinueWatchingItem,
  MediaItem,
  MediaLibrary,
} from "../../domain/entities/media";
import { ok, type Result } from "../../domain/errors/domainError";
import type { MediaRepository } from "../../domain/repositories";

export interface HomeDashboardData {
  readonly libraries: readonly MediaLibrary[];
  readonly continueWatching: readonly ContinueWatchingItem[];
  readonly recentItems: readonly MediaItem[];
  readonly summary: Readonly<Record<string, number>>;
}

export class HomeUseCases {
  constructor(private readonly mediaRepo: MediaRepository) {}

  async loadDashboard(): Promise<Result<HomeDashboardData>> {
    const [libsRes, continueRes, recentRes, sumRes] = await Promise.all([
      this.mediaRepo.getMediaLibraries(),
      this.mediaRepo.getContinueWatching(),
      this.mediaRepo.browseItems({
        page: 1,
        pageSize: 20,
        sortColumn: "create_time",
        sortType: "DESC",
      }),
      this.mediaRepo.getMediaSummary(),
    ]);

    if (!libsRes.ok && !continueRes.ok && !recentRes.ok) {
      return libsRes;
    }

    return ok({
      libraries: libsRes.ok ? libsRes.value : [],
      continueWatching: continueRes.ok ? continueRes.value : [],
      recentItems: recentRes.ok ? recentRes.value.items : [],
      summary: sumRes.ok ? sumRes.value : {},
    });
  }
}
