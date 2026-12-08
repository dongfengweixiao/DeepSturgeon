//! TSX-facing bridge around `nsh-erika` (hardware-accelerated video/audio/ASS
//! subtitle engine with zero-copy dma-buf rendering on Linux and D3D11 shared
//! texture rendering on Windows).
//!
//! Exports:
//! - `ErikaEngine` (`#[module]`): platform availability query (`ErikaEngine.available()`)
//! - `ErikaPlayerView` (`#[component]`): persistent video surface accepting
//!   JS-friendly props (`src`, `headersJson`, `startMs`, `openSeq`, `playing`,
//!   `muted`, `volume`, `rate`, `seekSeq`/`seekMs`, `audioTrackSeq`/`audioTrackId`,
//!   `subtitleTrackSeq`/`subtitleTrackId`) and emitting playback events.

use nsh_core::prelude::*;
use serde_json::Value;

/// Platform availability query for the embedded `nsh-erika` video backend.
#[module]
pub struct ErikaEngine;

#[module]
impl ErikaEngine {
    /// Returns `true` when `nsh-erika` is compiled into this target (Linux / Windows).
    pub fn available() -> bool {
        cfg!(any(target_os = "linux", target_os = "windows"))
    }
}

/// Progress snapshot emitted at ~10Hz while playing.
#[derive(Debug, Clone, PartialEq, JsObject)]
pub struct ErikaProgressPayload {
    pub position_ms: u64,
    pub duration_ms: Option<u64>,
}

/// Track descriptor forwarded from `nsh-erika` to TSX.
#[derive(Debug, Clone, PartialEq, JsObject)]
pub struct ErikaTrackPayload {
    pub id: i64,
    /// `"video" | "audio" | "subtitle"`
    pub kind: SharedString,
    pub title: Option<SharedString>,
    pub language: Option<SharedString>,
    pub codec: Option<SharedString>,
    pub selected: bool,
    pub can_remove: bool,
}

/// Currently active track selection (`None` means track disabled).
#[derive(Debug, Clone, Default, PartialEq, JsObject)]
pub struct ErikaSelectionPayload {
    pub video: Option<i64>,
    pub audio: Option<i64>,
    pub subtitle: Option<i64>,
}

/// Events emitted by `<ErikaPlayerView>` to TSX.
#[derive(Debug, Clone, PartialEq, Event)]
pub enum ErikaPlayerEvent {
    /// Playback state name (`idle`, `opening`, `ready`, `playing`, `paused`, `stopped`, `closed`, `error`).
    StateChange(SharedString),
    /// 10Hz playback position & duration in milliseconds.
    Progress(ErikaProgressPayload),
    /// Media reached natural end-of-stream.
    Ended,
    /// Network / decoder buffering state changed.
    Buffering(bool),
    /// Full track list changed (after probe or external subtitle attach).
    TracksChange(Vec<ErikaTrackPayload>),
    /// Active audio/subtitle/video track selection changed.
    SelectionChange(ErikaSelectionPayload),
    /// Fatal or recoverable playback error message.
    Error(SharedString),
}

/// Props for `<ErikaPlayerView>` from TSX.
#[derive(Debug, Clone, PartialEq, Props)]
pub struct ErikaPlayerViewProps {
    /// Media URI (empty string keeps the engine idle without error).
    #[prop(default)]
    pub src: Prop<SharedString>,
    /// JSON object of HTTP headers (`{"Authorization":"...","Cookie":"..."}`).
    #[prop(default)]
    pub headers_json: Prop<SharedString>,
    /// Initial resume position in milliseconds (0 = start from beginning).
    #[prop(default)]
    pub start_ms: Prop<u64>,
    /// Monotonically incremented by TSX whenever a media open/reload is requested.
    #[prop(default)]
    pub open_seq: Prop<u32>,
    /// Desired play/pause state.
    #[prop(default)]
    pub playing: Prop<Option<bool>>,
    /// Desired mute state.
    #[prop(default)]
    pub muted: Prop<Option<bool>>,
    /// Desired volume in `0.0..=1.0`.
    #[prop(default)]
    pub volume: Prop<Option<f32>>,
    /// Desired playback rate (`0.5..=2.0`).
    #[prop(default)]
    pub rate: Prop<Option<f64>>,
    /// Edge-triggered seek counter; increment alongside `seekMs` to seek.
    #[prop(default)]
    pub seek_seq: Prop<u32>,
    /// Seek target in milliseconds.
    #[prop(default)]
    pub seek_ms: Prop<u64>,
    /// Edge-triggered audio track selection counter.
    #[prop(default)]
    pub audio_track_seq: Prop<u32>,
    /// Audio track id (`>= 0` selects track, `< 0` disables audio).
    #[prop(default)]
    pub audio_track_id: Prop<i64>,
    /// Edge-triggered subtitle track selection counter.
    #[prop(default)]
    pub subtitle_track_seq: Prop<u32>,
    /// Subtitle track id (`>= 0` selects track, `< 0` disables subtitles).
    #[prop(default)]
    pub subtitle_track_id: Prop<i64>,
}

/// Parses a JSON object (`{"Key": "Value"}`) into header pairs for `MediaRequest`.
pub fn parse_headers_json(raw: &str) -> Vec<(String, String)> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Vec::new();
    }
    let Ok(Value::Object(map)) = serde_json::from_str::<Value>(trimmed) else {
        return Vec::new();
    };
    let mut headers = Vec::with_capacity(map.len());
    for (k, v) in map {
        if k.trim().is_empty() {
            continue;
        }
        if let Some(s) = v.as_str()
            && !s.is_empty()
        {
            headers.push((k, s.to_owned()));
        }
    }
    headers
}

#[cfg(any(target_os = "linux", target_os = "windows"))]
fn map_state_name(state: nsh_erika::simple::VideoState) -> SharedString {
    use nsh_erika::simple::VideoState;
    match state {
        VideoState::Idle => "idle",
        VideoState::Opening => "opening",
        VideoState::Ready => "ready",
        VideoState::Playing => "playing",
        VideoState::Paused => "paused",
        VideoState::Stopped => "stopped",
        VideoState::Closed => "closed",
        VideoState::Error => "error",
    }
    .into()
}

#[cfg(any(target_os = "linux", target_os = "windows"))]
fn map_track(track: &nsh_erika::simple::VideoTrack) -> ErikaTrackPayload {
    use nsh_erika::simple::VideoTrackKind;
    let kind = match track.kind {
        VideoTrackKind::Video => "video",
        VideoTrackKind::Audio => "audio",
        VideoTrackKind::Subtitle => "subtitle",
    };
    ErikaTrackPayload {
        id: track.id,
        kind: kind.into(),
        title: track.title.clone(),
        language: track.language.clone(),
        codec: track.codec.clone(),
        selected: track.selected,
        can_remove: track.can_remove,
    }
}

/// Persistent embedded video player backed by `nsh-erika` on Linux/Windows.
///
/// Important: keep `<ErikaPlayerView>` stably mounted inside `PlayerScreen`
/// (do NOT wrap it in `<If>` blocks that toggle on loading/session updates) so
/// the GPU/decoder session is created once on screen mount and cleanly stopped
/// on unmount.
#[component]
pub fn ErikaPlayerView(
    props: ErikaPlayerViewProps,
    cx: Scope<ErikaPlayerEvent>,
) -> impl IntoElement {
    #[cfg(any(target_os = "linux", target_os = "windows"))]
    {
        use std::time::Duration;
        use nsh_erika::simple::{
            CommandRequest, SelectedTracks, VideoCommand, VideoProgress, VideoState, VideoTrack,
        };

        let player = match nsh_erika::ErikaPlayer::new() {
            Ok(p) => p,
            Err(err) => {
                let msg: SharedString = format!("Erika 播放器初始化失败：{err}").into();
                log::error!("{msg}");
                let err_msg = msg.clone();
                spawn(async move {
                    cx.emit(ErikaPlayerEvent::Error(err_msg));
                });
                return view()
                    .flex_1()
                    .bg(nsh_core::color::rgb(0x000000))
                    .into_element();
            }
        };

        // Apply initial settings before the first `open`.
        if let Some(vol) = props.volume.get_untracked() {
            player.set_volume(vol.clamp(0.0, 1.0));
        }
        if let Some(m) = props.muted.get_untracked() {
            player.set_muted(m);
        }
        if let Some(r) = props.rate.get_untracked()
            && r > 0.0
        {
            player.set_rate(r);
        }

        // Open/switch media when `open_seq` or `src` changes.
        let p_open = player.clone();
        let src_prop = props.src.clone();
        let headers_prop = props.headers_json.clone();
        let start_prop = props.start_ms.clone();
        let open_seq_prop = props.open_seq.clone();
        let playing_for_open = props.playing.clone();
        effect(move || {
            let _seq = open_seq_prop.get();
            let uri = src_prop.get();
            let trimmed = uri.as_str().trim();
            if trimmed.is_empty() {
                return;
            }
            let headers = parse_headers_json(headers_prop.get_untracked().as_str());
            let start_ms = start_prop.get_untracked();
            let mut req = nsh_erika::MediaRequest::new(trimmed.to_owned());
            if !headers.is_empty() {
                req = req.with_http_headers(headers);
            }
            if start_ms > 0 {
                req = req.with_start_position(Some(Duration::from_millis(start_ms)));
            }
            p_open.open(req);
            if playing_for_open.get_untracked().unwrap_or(true) {
                p_open.play();
            }
        });

        // Edge-triggered commands (seek / audio track / subtitle track).
        let command = signal(Option::<CommandRequest>::None);
        {
            let seek_seq_prop = props.seek_seq.clone();
            let seek_ms_prop = props.seek_ms.clone();
            effect(move || {
                let seq = seek_seq_prop.get();
                if seq > 0 {
                    let ms = seek_ms_prop.get_untracked();
                    command.set(Some(CommandRequest::new(VideoCommand::Seek(
                        Duration::from_millis(ms),
                    ))));
                }
            });
        }
        {
            let audio_seq_prop = props.audio_track_seq.clone();
            let audio_id_prop = props.audio_track_id.clone();
            effect(move || {
                let seq = audio_seq_prop.get();
                if seq > 0 {
                    let id = audio_id_prop.get_untracked();
                    command.set(Some(CommandRequest::new(VideoCommand::SelectAudio(
                        (id >= 0).then_some(id),
                    ))));
                }
            });
        }
        {
            let sub_seq_prop = props.subtitle_track_seq.clone();
            let sub_id_prop = props.subtitle_track_id.clone();
            effect(move || {
                let seq = sub_seq_prop.get();
                if seq > 0 {
                    let id = sub_id_prop.get_untracked();
                    command.set(Some(CommandRequest::new(VideoCommand::SelectSubtitle(
                        (id >= 0).then_some(id),
                    ))));
                }
            });
        }

        let playing_prop = props.playing.clone();
        let muted_prop = props.muted.clone();
        let volume_prop = props.volume.clone();
        let rate_prop = props.rate.clone();

        nsh_erika::erika_video_for(player)
            .playing(move || playing_prop.get())
            .muted(move || muted_prop.get())
            .volume(move || volume_prop.get().map(|v| v.clamp(0.0, 1.0)))
            .rate(move || rate_prop.get().filter(|r| *r > 0.0))
            .command(move || command.get())
            .on_state_change(move |state: &VideoState| {
                cx.emit(ErikaPlayerEvent::StateChange(map_state_name(*state)));
            })
            .on_progress(move |progress: &VideoProgress| {
                cx.emit(ErikaPlayerEvent::Progress(ErikaProgressPayload {
                    position_ms: progress.position_ms,
                    duration_ms: progress.duration_ms,
                }));
            })
            .on_ended(move || {
                cx.emit(ErikaPlayerEvent::Ended);
            })
            .on_buffering(move |buffering: &bool| {
                cx.emit(ErikaPlayerEvent::Buffering(*buffering));
            })
            .on_tracks_change(move |tracks: &Vec<VideoTrack>| {
                let mapped = tracks.iter().map(map_track).collect();
                cx.emit(ErikaPlayerEvent::TracksChange(mapped));
            })
            .on_selection_change(move |selection: &SelectedTracks| {
                cx.emit(ErikaPlayerEvent::SelectionChange(ErikaSelectionPayload {
                    video: selection.video,
                    audio: selection.audio,
                    subtitle: selection.subtitle,
                }));
            })
            .on_error(move |message: &SharedString| {
                cx.emit(ErikaPlayerEvent::Error(message.clone()));
            })
            .flex_1()
            .into_element()
    }

    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    {
        let _ = props;
        spawn(async move {
            cx.emit(ErikaPlayerEvent::Error(
                "当前平台暂不支持 nsh-erika，请使用系统原生播放器或外部 mpv".into(),
            ));
        });
        view()
            .flex_1()
            .bg(nsh_core::color::rgb(0x000000))
            .into_element()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_headers_json_extracts_valid_string_pairs() {
        let parsed = parse_headers_json(
            r#"{"Authorization":"tok-123","Cookie":"a=1","Empty":"","Num":42}"#,
        );
        assert!(parsed.contains(&("Authorization".to_owned(), "tok-123".to_owned())));
        assert!(parsed.contains(&("Cookie".to_owned(), "a=1".to_owned())));
        assert_eq!(parsed.len(), 2);
    }

    #[test]
    fn parse_headers_json_handles_empty_and_invalid_input() {
        assert!(parse_headers_json("").is_empty());
        assert!(parse_headers_json("not json").is_empty());
        assert!(parse_headers_json("[]").is_empty());
    }

    #[test]
    fn erika_engine_availability_matches_target_os() {
        assert_eq!(
            ErikaEngine::available(),
            cfg!(any(target_os = "linux", target_os = "windows"))
        );
    }

    #[cfg(any(target_os = "linux", target_os = "windows"))]
    #[test]
    #[ignore = "requires DEEPSTURGEON_PROBE_URL and a live HTTP media stream"]
    fn erika_live_http_stream_probe() {
        use std::time::{Duration, Instant};

        let url = std::env::var("DEEPSTURGEON_PROBE_URL").expect("DEEPSTURGEON_PROBE_URL");
        let headers_json = std::env::var("DEEPSTURGEON_PROBE_HEADERS_JSON").unwrap_or_default();
        let headers = parse_headers_json(&headers_json);

        let player = nsh_erika::ErikaPlayer::new().expect("ErikaPlayer::new");
        let mut req = nsh_erika::MediaRequest::new(url);
        if !headers.is_empty() {
            req = req.with_http_headers(headers);
        }
        player.set_muted(true);
        player.open(req);
        player.play();

        let deadline = Instant::now() + Duration::from_secs(12);
        let mut reached_playing = false;
        let mut saw_progress = false;
        while Instant::now() < deadline {
            let state = player.state();
            if let Some(err) = player.last_error() {
                panic!("erika playback error: {err}");
            }
            if matches!(state, nsh_erika::PlayerState::Playing) {
                reached_playing = true;
            }
            let prog = player.progress();
            if reached_playing && prog.position > Duration::from_millis(300) {
                saw_progress = true;
                let tracks = player.tracks().list();
                println!(
                    "Erika live probe OK: state={:?}, pos={:?}, dur={:?}, tracks={}",
                    state,
                    prog.position,
                    prog.duration,
                    tracks.len()
                );
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }

        player.stop();
        assert!(reached_playing, "player never reached Playing state");
        assert!(saw_progress, "player never advanced playback position");
    }
}
