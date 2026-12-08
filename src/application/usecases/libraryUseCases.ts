import type {
  BrowseQuery,
  GenreTag,
  LibraryFilterOptions,
  MediaItem,
  PagedResult,
} from "../../domain/entities/media";
import { ok, type Result } from "../../domain/errors/domainError";
import type { MediaRepository, TagRepository } from "../../domain/repositories";

export class LibraryUseCases {
  constructor(
    private readonly mediaRepo: MediaRepository,
    private readonly tagRepo: TagRepository,
  ) {}

  browse(query: BrowseQuery): Promise<Result<PagedResult<MediaItem>>> {
    return this.mediaRepo.browseItems(query);
  }

  getGenres(): Promise<Result<readonly GenreTag[]>> {
    return this.tagRepo.getGenres("zh-CN");
  }

  getFilterOptions(params: {
    ancestorGuid?: string;
    isFavorite: boolean;
    type?: string;
  }): Promise<Result<LibraryFilterOptions>> {
    return this.tagRepo.getLibraryFilters(params);
  }

  async search(keyword: string): Promise<Result<readonly MediaItem[]>> {
    const trimmed = keyword.trim();
    if (!trimmed) {
      return ok([]);
    }
    return this.mediaRepo.searchItems(trimmed);
  }
}
