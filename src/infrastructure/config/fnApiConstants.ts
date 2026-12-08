export const FN_API_CONFIG = {
  apiBase: "/v/api/v1",
  userAgent:
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
  trimClient: "web",
  trimClientVersion: "616",
  appName: "trimemedia-web",
  defaultTimeoutMs: 12000,
  maxRetries: 2,
} as const;

export const FN_ENDPOINTS = {
  login: "/v/api/v1/login",
  userInfo: "/v/api/v1/user/info",
  userLogout: "/v/api/v1/user/logout",
  mediaDbList: "/v/api/v1/mediadb/list",
  mediaDbSum: "/v/api/v1/mediadb/sum",
  playList: "/v/api/v1/play/list",
  playInfo: "/v/api/v1/play/info",
  playPlay: "/v/api/v1/play/play",
  playRecord: "/v/api/v1/play/record",
  mediaP: "/v/api/v1/media/p",
  itemList: "/v/api/v1/item/list",
  favoriteList: "/v/api/v1/favorite/list",
  searchList: "/v/api/v1/search/list",
  itemByGuid: (guid: string) => `/v/api/v1/item/${encodeURIComponent(guid)}`,
  stream: "/v/api/v1/stream",
  streamListByGuid: (guid: string) => `/v/api/v1/stream/list/${encodeURIComponent(guid)}`,
  personListByGuid: (guid: string) => `/v/api/v1/person/list/${encodeURIComponent(guid)}`,
  personByGuid: (guid: string) => `/v/api/v1/person/${encodeURIComponent(guid)}`,
  personItemList: "/v/api/v1/person/item/list",
  seasonListByGuid: (guid: string) => `/v/api/v1/season/list/${encodeURIComponent(guid)}`,
  episodeListByGuid: (guid: string) => `/v/api/v1/episode/list/${encodeURIComponent(guid)}`,
  favorite: "/v/api/v1/item/favorite",
  watched: "/v/api/v1/item/watched",
  tagGenres: "/v/api/v1/tag/genres",
  tagList: "/v/api/v1/tag/list",
} as const;

export const STORAGE_KEYS = {
  authSession: "deepsturgeon.auth.session",
  loginHistory: "deepsturgeon.auth.history",
  deviceId: "deepsturgeon.device.id",
  settings: "deepsturgeon.app.settings",
} as const;
