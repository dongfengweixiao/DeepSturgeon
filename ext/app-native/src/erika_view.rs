//! TSX-facing bridge around `nsh-erika` (hardware-accelerated video/audio/ASS
//! subtitle engine with zero-copy dma-buf rendering on Linux and D3D11 shared
//! texture rendering on Windows).
//!
//! Exports:
//! - `ErikaEngine` (`#[module]`): platform availability query (`ErikaEngine.available()`)
//! - `ErikaPlayerView` (`#[component]`): persistent video surface accepting atomic
//!   JSON props (`sourceJson` for URI + HTTP headers + resume position + seq, and
//!   `commandJson` for edge-triggered seek/track commands) so JS->Rust prop delivery
//!   can never split a URI from its authentication headers.

use nsh_core::prelude::*;
use serde::Deserialize;
use std::collections::HashMap;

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
    /// Atomic JSON media open payload:
    /// `{"seq": 1, "uri": "http://...", "headers": {"Authorization": "..."}, "startMs": 0}`
    /// Empty string keeps the engine idle without error.
    #[prop(default)]
    pub source_json: Prop<SharedString>,
    /// Atomic JSON edge-triggered command payload:
    /// `{"seq": 1, "type": "seek", "ms": 12000}` /
    /// `{"seq": 2, "type": "selectAudio", "id": 1}` /
    /// `{"seq": 3, "type": "selectSubtitle", "id": null}` /
    /// `{"seq": 4, "type": "stop"}`
    #[prop(default)]
    pub command_json: Prop<SharedString>,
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
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParsedSourceRequest {
    #[serde(default)]
    pub seq: u32,
    pub uri: String,
    #[serde(default)]
    pub headers: HashMap<String, String>,
    #[serde(default)]
    pub start_ms: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParsedCommandRequest {
    #[serde(default)]
    pub seq: u32,
    #[serde(rename = "type")]
    pub kind: String,
    #[serde(default)]
    pub ms: u64,
    #[serde(default)]
    pub id: Option<i64>,
}

/// Parses an atomic `sourceJson` payload into URI, sanitized headers, start offset, and sequence number.
pub fn parse_source_json(raw: &str) -> Option<(u32, String, Vec<(String, String)>, u64)> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    let parsed: ParsedSourceRequest = serde_json::from_str(trimmed).ok()?;
    let uri = parsed.uri.trim().to_owned();
    if uri.is_empty() {
        return None;
    }
    let mut headers: Vec<(String, String)> = parsed
        .headers
        .into_iter()
        .filter(|(k, v)| !k.trim().is_empty() && !v.is_empty())
        .collect();
    headers.sort_by(|a, b| a.0.cmp(&b.0));
    Some((parsed.seq, uri, headers, parsed.start_ms))
}

/// Parses an atomic `commandJson` payload.
pub fn parse_command_json(raw: &str) -> Option<ParsedCommandRequest> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    let parsed: ParsedCommandRequest = serde_json::from_str(trimmed).ok()?;
    if parsed.seq == 0 || parsed.kind.trim().is_empty() {
        return None;
    }
    Some(parsed)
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
        use std::cell::Cell;
        use std::time::Duration;
        use nsh_erika::simple::{
            CommandRequest, SelectedTracks, VideoCommand, VideoProgress, VideoState, VideoTrack,
        };

        crate::logger::ensure_initialized();
        let player = match nsh_erika::ErikaPlayer::new() {
            Ok(p) => p,
            Err(err) => {
                let msg: SharedString = format!("Erika 播放器初始化失败：{err}").into();
                crate::logger::write_line("ERROR", "erika_view", msg.as_str());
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

        use std::sync::atomic::{AtomicU64, Ordering};
        static NEXT_VIEW_ID: AtomicU64 = AtomicU64::new(1);
        let session_id = NEXT_VIEW_ID.fetch_add(1, Ordering::Relaxed);
        crate::logger::write_line(
            "INFO",
            "erika_view",
            &format!("ErikaPlayerView mounted (view_id={session_id})"),
        );

        // Periodic frame/render diagnostics every 2s so black-screen / layout / dma-buf issues
        // immediately show exact decoded vs rendered frame counts and errors in deepsturgeon.log.
        let _diag_ticker = stored(set_interval(Duration::from_secs(2), {
            let p = player.clone();
            move || {
                if !p.has_media() {
                    return;
                }
                let prog = p.progress();
                let counters = p.frame_counters();
                let (dec, ren) = counters.map_or((0, 0), |c| (c.decoded, c.rendered));
                crate::logger::write_line(
                    "INFO",
                    "erika_view",
                    &format!(
                        "stats session={session_id} state={:?} pos={}ms dur={:?} aspect={:?} decoded={} rendered={} last_err={:?}",
                        p.state(),
                        prog.position.as_millis(),
                        prog.duration.map(|d| d.as_millis()),
                        p.video_aspect(),
                        dec,
                        ren,
                        p.last_error(),
                    ),
                );
            }
        }));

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

        // Open/switch media atomically whenever `source_json` updates with a new `seq`.
        let p_open = player.clone();
        let source_prop = props.source_json.clone();
        let playing_for_open = props.playing.clone();
        let last_opened_seq = Cell::new(0u32);
        effect(move || {
            let raw = source_prop.get();
            let Some((seq, uri, headers, start_ms)) = parse_source_json(raw.as_str()) else {
                return;
            };
            if seq != 0 && seq == last_opened_seq.get() {
                return;
            }
            last_opened_seq.set(seq);

            let header_keys: Vec<&str> = headers.iter().map(|(k, _)| k.as_str()).collect();
            let safe_uri = uri.split('?').next().unwrap_or(&uri);
            crate::logger::write_line(
                "INFO",
                "erika_view",
                &format!(
                    "open seq={seq} session={session_id} uri={safe_uri} headers={header_keys:?} start_ms={start_ms}"
                ),
            );

            let mut req = nsh_erika::MediaRequest::new(uri);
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

        // Atomic edge-triggered commands (seek / audio track / subtitle track / stop).
        let command = signal(Option::<CommandRequest>::None);
        {
            let cmd_prop = props.command_json.clone();
            let last_cmd_seq = Cell::new(0u32);
            effect(move || {
                let raw = cmd_prop.get();
                let Some(parsed) = parse_command_json(raw.as_str()) else {
                    return;
                };
                if parsed.seq == last_cmd_seq.get() {
                    return;
                }
                last_cmd_seq.set(parsed.seq);
                crate::logger::write_line(
                    "INFO",
                    "erika_view",
                    &format!("command seq={} type={} ms={} id={:?}", parsed.seq, parsed.kind, parsed.ms, parsed.id),
                );
                let video_cmd = match parsed.kind.as_str() {
                    "seek" => VideoCommand::Seek(Duration::from_millis(parsed.ms)),
                    "selectAudio" => VideoCommand::SelectAudio(parsed.id.filter(|id| *id >= 0)),
                    "selectSubtitle" => {
                        VideoCommand::SelectSubtitle(parsed.id.filter(|id| *id >= 0))
                    }
                    "stop" => VideoCommand::Stop,
                    _ => return,
                };
                command.set(Some(CommandRequest::new(video_cmd)));
            });
        }

        let playing_prop = props.playing.clone();
        let muted_prop = props.muted.clone();
        let volume_prop = props.volume.clone();
        let rate_prop = props.rate.clone();

        view()
            .flex_col()
            .flex_1()
            .w_full()
            .h_full()
            .on_layout(move |bounds: &Bounds<Points>| {
                crate::logger::write_line(
                    "INFO",
                    "erika_view",
                    &format!(
                        "outer layout session={session_id} size={:.1}x{:.1}",
                        bounds.size.width.0, bounds.size.height.0
                    ),
                );
            })
            .child(
                nsh_erika::erika_video_for(player)
                    .playing(move || playing_prop.get())
                    .muted(move || muted_prop.get())
                    .volume(move || volume_prop.get().map(|v| v.clamp(0.0, 1.0)))
                    .rate(move || rate_prop.get().filter(|r| *r > 0.0))
                    .command(move || command.get())
                    .on_state_change(move |state: &VideoState| {
                        let name = map_state_name(*state);
                        crate::logger::write_line(
                            "INFO",
                            "erika_view",
                            &format!("state session={session_id} -> {}", name.as_str()),
                        );
                        cx.emit(ErikaPlayerEvent::StateChange(name));
                    })
                    .on_progress(move |progress: &VideoProgress| {
                        cx.emit(ErikaPlayerEvent::Progress(ErikaProgressPayload {
                            position_ms: progress.position_ms,
                            duration_ms: progress.duration_ms,
                        }));
                    })
                    .on_ended(move || {
                        crate::logger::write_line("INFO", "erika_view", &format!("ended session={session_id}"));
                        cx.emit(ErikaPlayerEvent::Ended);
                    })
                    .on_buffering(move |buffering: &bool| {
                        crate::logger::write_line(
                            "INFO",
                            "erika_view",
                            &format!("buffering session={session_id} -> {buffering}"),
                        );
                        cx.emit(ErikaPlayerEvent::Buffering(*buffering));
                    })
                    .on_tracks_change(move |tracks: &Vec<VideoTrack>| {
                        let mapped: Vec<ErikaTrackPayload> = tracks.iter().map(map_track).collect();
                        crate::logger::write_line(
                            "INFO",
                            "erika_view",
                            &format!("tracks session={session_id} count={}", mapped.len()),
                        );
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
                        crate::logger::write_line(
                            "ERROR",
                            "erika_view",
                            &format!("error session={session_id}: {}", message.as_str()),
                        );
                        cx.emit(ErikaPlayerEvent::Error(message.clone()));
                    })
                    .flex_1()
                    .w_full()
                    .h_full()
                    .on_layout(move |bounds: &Bounds<Points>| {
                        crate::logger::write_line(
                            "INFO",
                            "erika_view",
                            &format!(
                                "video layout session={session_id} size={:.1}x{:.1}",
                                bounds.size.width.0, bounds.size.height.0
                            ),
                        );
                    }),
            )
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
    fn parse_source_json_extracts_atomic_uri_headers_and_start() {
        let parsed = parse_source_json(
            r#"{"seq":2,"uri":"http://192.168.10.156:5666/v/api/v1/media/range/abc","headers":{"Authorization":"tok-123","Cookie":"Trim-MC-token=tok-123","Empty":""},"startMs":45000}"#,
        )
        .expect("should parse valid source json");
        assert_eq!(parsed.0, 2);
        assert_eq!(
            parsed.1,
            "http://192.168.10.156:5666/v/api/v1/media/range/abc"
        );
        assert_eq!(
            parsed.2,
            vec![
                ("Authorization".to_owned(), "tok-123".to_owned()),
                ("Cookie".to_owned(), "Trim-MC-token=tok-123".to_owned()),
            ]
        );
        assert_eq!(parsed.3, 45_000);
    }

    #[test]
    fn parse_source_json_rejects_empty_or_invalid() {
        assert!(parse_source_json("").is_none());
        assert!(parse_source_json("not json").is_none());
        assert!(parse_source_json(r#"{"seq":1,"uri":"   "}"#).is_none());
    }

    #[test]
    fn parse_command_json_handles_seek_and_track_commands() {
        let seek = parse_command_json(r#"{"seq":1,"type":"seek","ms":12345}"#)
            .expect("seek should parse");
        assert_eq!(seek.seq, 1);
        assert_eq!(seek.kind, "seek");
        assert_eq!(seek.ms, 12345);

        let sub_off = parse_command_json(r#"{"seq":2,"type":"selectSubtitle","id":null}"#)
            .expect("sub off should parse");
        assert_eq!(sub_off.id, None);
        assert!(parse_command_json(r#"{"seq":0,"type":"seek","ms":10}"#).is_none());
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
        let source_payload = serde_json::json!({
            "seq": 1,
            "uri": url,
            "headers": serde_json::from_str::<serde_json::Value>(&headers_json).unwrap_or_default(),
            "startMs": 0
        })
        .to_string();
        let (_, uri, headers, _) =
            parse_source_json(&source_payload).expect("probe source payload");

        let player = nsh_erika::ErikaPlayer::new().expect("ErikaPlayer::new");
        let mut req = nsh_erika::MediaRequest::new(uri);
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
