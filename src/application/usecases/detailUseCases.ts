import type {
  EpisodeItem,
  MediaDetail,
  MediaItem,
  PersonCredit,
  PersonDetail,
  SeasonItem,
  StreamBundle,
} from "../../domain/entities/media";
import { ok, type Result } from "../../domain/errors/domainError";
import type { MediaRepository } from "../../domain/repositories";

export interface MovieDetailBundle {
  readonly detail: MediaDetail;
  readonly streams: StreamBundle | null;
  readonly cast: readonly PersonCredit[];
}

export interface TvDetailBundle {
  readonly detail: MediaDetail;
  readonly seasons: readonly SeasonItem[];
  readonly initialSeasonGuid: string | null;
  readonly episodes: readonly EpisodeItem[];
  readonly cast: readonly PersonCredit[];
}

export interface PersonDetailBundle {
  readonly person: PersonDetail;
  readonly actedWorks: readonly MediaItem[];
  readonly directedWorks: readonly MediaItem[];
}

export class DetailUseCases {
  constructor(private readonly mediaRepo: MediaRepository) {}

  async loadMovieDetail(guid: string): Promise<Result<MovieDetailBundle>> {
    const [detailRes, streamRes, castRes] = await Promise.all([
      this.mediaRepo.getItemDetail(guid),
      this.mediaRepo.getStreamList(guid),
      this.mediaRepo.getPersonList(guid),
    ]);

    if (!detailRes.ok) {
      return detailRes;
    }

    return ok({
      detail: detailRes.value,
      streams: streamRes.ok ? streamRes.value : null,
      cast: castRes.ok ? castRes.value : [],
    });
  }

  async loadTvDetail(guid: string): Promise<Result<TvDetailBundle>> {
    const [detailRes, seasonsRes, castRes] = await Promise.all([
      this.mediaRepo.getItemDetail(guid),
      this.mediaRepo.getSeasons(guid),
      this.mediaRepo.getPersonList(guid),
    ]);

    if (!detailRes.ok) {
      return detailRes;
    }

    const seasons = seasonsRes.ok ? seasonsRes.value : [];
    const initialSeason = seasons[0] ?? null;
    let episodes: readonly EpisodeItem[] = [];
    if (initialSeason) {
      const epRes = await this.mediaRepo.getEpisodes(initialSeason.guid);
      if (epRes.ok) {
        episodes = epRes.value;
      }
    } else if (detailRes.value.type === "Season") {
      const epRes = await this.mediaRepo.getEpisodes(guid);
      if (epRes.ok) {
        episodes = epRes.value;
      }
    }

    return ok({
      detail: detailRes.value,
      seasons,
      initialSeasonGuid: initialSeason?.guid ?? (detailRes.value.type === "Season" ? guid : null),
      episodes,
      cast: castRes.ok ? castRes.value : [],
    });
  }

  loadSeasonEpisodes(seasonGuid: string): Promise<Result<readonly EpisodeItem[]>> {
    return this.mediaRepo.getEpisodes(seasonGuid);
  }

  async loadPersonDetail(personGuid: string): Promise<Result<PersonDetailBundle>> {
    const [personRes, actorRes, directorRes] = await Promise.all([
      this.mediaRepo.getPersonDetail(personGuid),
      this.mediaRepo.getPersonWorks(personGuid, "Actor"),
      this.mediaRepo.getPersonWorks(personGuid, "Director"),
    ]);

    if (!personRes.ok) {
      return personRes;
    }

    return ok({
      person: personRes.value,
      actedWorks: actorRes.ok ? actorRes.value : [],
      directedWorks: directorRes.ok ? directorRes.value : [],
    });
  }

  toggleFavorite(guid: string, nextFavorite: boolean): Promise<Result<boolean>> {
    return this.mediaRepo.setFavorite(guid, nextFavorite);
  }

  toggleWatched(guid: string, nextWatched: boolean): Promise<Result<boolean>> {
    return this.mediaRepo.setWatched(guid, nextWatched);
  }
}
