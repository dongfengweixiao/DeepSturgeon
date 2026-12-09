import { AuthUseCases } from "./usecases/authUseCases";
import { DetailUseCases } from "./usecases/detailUseCases";
import { HomeUseCases } from "./usecases/homeUseCases";
import { LibraryUseCases } from "./usecases/libraryUseCases";
import { PlaybackUseCases } from "./usecases/playbackUseCases";
import { SettingsUseCases } from "./usecases/settingsUseCases";
import type {
  AppLoggerPort,
  AuthSignerPort,
  CredentialVaultPort,
  EmbeddedVideoEnginePort,
  ExternalPlayerPort,
  KeyValueStorePort,
  MediaProxyPort,
} from "../domain/services/ports";
import {
  NativeAppLogger,
  NativeAuthSigner,
  NativeCredentialVault,
  NativeEmbeddedVideoEngine,
  NativeExternalPlayer,
  NativeMediaProxy,
} from "../infrastructure/native/nativeAdapters";
import { FnHttpClient } from "../infrastructure/network/fnHttpClient";
import { PlayerEngineRegistry } from "../infrastructure/player/playerEngineRegistry";
import { AuthRepositoryImpl } from "../infrastructure/repositories/authRepositoryImpl";
import { MediaRepositoryImpl } from "../infrastructure/repositories/mediaRepositoryImpl";
import { SettingsRepositoryImpl } from "../infrastructure/repositories/settingsRepositoryImpl";
import { TagRepositoryImpl } from "../infrastructure/repositories/tagRepositoryImpl";
import { UserRepositoryImpl } from "../infrastructure/repositories/userRepositoryImpl";
import { NshKeyValueStore } from "../infrastructure/storage/nshKeyValueStore";

export interface AppContainer {
  readonly auth: AuthUseCases;
  readonly home: HomeUseCases;
  readonly library: LibraryUseCases;
  readonly detail: DetailUseCases;
  readonly playback: PlaybackUseCases;
  readonly settings: SettingsUseCases;
  readonly proxy: MediaProxyPort;
  readonly embeddedEngine: EmbeddedVideoEnginePort;
  readonly externalPlayer: ExternalPlayerPort;
  readonly logger: AppLoggerPort;
}

export interface ContainerOverrides {
  signer?: AuthSignerPort;
  vault?: CredentialVaultPort;
  proxy?: MediaProxyPort;
  embeddedEngine?: EmbeddedVideoEnginePort;
  externalPlayer?: ExternalPlayerPort;
  logger?: AppLoggerPort;
  store?: KeyValueStorePort;
}

export function createAppContainer(overrides: ContainerOverrides = {}): AppContainer {
  const logger = overrides.logger ?? new NativeAppLogger();
  logger.init();
  const signer = overrides.signer ?? new NativeAuthSigner();
  const vault = overrides.vault ?? new NativeCredentialVault();
  const proxy = overrides.proxy ?? new NativeMediaProxy();
  const embeddedEngine = overrides.embeddedEngine ?? new NativeEmbeddedVideoEngine();
  const externalPlayer = overrides.externalPlayer ?? new NativeExternalPlayer();
  const store = overrides.store ?? new NshKeyValueStore();

  const http = new FnHttpClient(signer);
  const authRepo = new AuthRepositoryImpl(http, store);
  const userRepo = new UserRepositoryImpl(http);
  const mediaRepo = new MediaRepositoryImpl(http);
  const tagRepo = new TagRepositoryImpl(http);
  const settingsRepo = new SettingsRepositoryImpl(store);
  const engineRegistry = new PlayerEngineRegistry(embeddedEngine, externalPlayer);

  return {
    auth: new AuthUseCases(authRepo, userRepo, vault, proxy),
    home: new HomeUseCases(mediaRepo),
    library: new LibraryUseCases(mediaRepo, tagRepo),
    detail: new DetailUseCases(mediaRepo),
    playback: new PlaybackUseCases(mediaRepo, authRepo, signer, proxy, externalPlayer),
    settings: new SettingsUseCases(settingsRepo, engineRegistry),
    proxy,
    embeddedEngine,
    externalPlayer,
    logger,
  };
}
