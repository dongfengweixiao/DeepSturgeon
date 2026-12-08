//! Local loopback HTTP proxy (`127.0.0.1:<ephemeral_port>`) that injects
//! FnOfficial `Authorization` and `Cookie` headers for native `<Image>`,
//! `<Video>` (GTK4/GStreamer), and external media players, supporting HTTP 206
//! Range streaming and HLS `.m3u8` URI rewriting.

use nsh_core::prelude::*;
use percent_encoding::{NON_ALPHANUMERIC, percent_decode_str, utf8_percent_encode};
use rand::RngCore;
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{Arc, OnceLock, RwLock};
use std::thread;
use std::time::Duration;
use url::Url;

const USER_AGENT: &str = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

#[derive(Clone, Default)]
struct ProxyCredentials {
    base_url: String,
    token: String,
    cookie: String,
}

struct ProxyServerState {
    port: u16,
    secret: String,
    creds: Arc<RwLock<ProxyCredentials>>,
}

static PROXY_STATE: OnceLock<ProxyServerState> = OnceLock::new();

/// Local loopback proxy that transparently authenticates `<Image>` and `<Video>` URLs.
#[module]
pub struct MediaProxy;

#[module]
impl MediaProxy {
    /// Starts the local loopback proxy (if not already running), updates active
    /// FnOfficial credentials, and returns the bound local port.
    pub fn configure(base_url: String, token: String, cookie: String) -> u16 {
        let state = ensure_started();
        if let Ok(mut guard) = state.creds.write() {
            guard.base_url = base_url.trim_end_matches('/').to_owned();
            guard.token = token;
            guard.cookie = cookie;
        }
        state.port
    }

    /// Clears stored proxy credentials on logout.
    pub fn clear() {
        if let Some(state) = PROXY_STATE.get()
            && let Ok(mut guard) = state.creds.write()
        {
            *guard = ProxyCredentials::default();
        }
    }

    /// Returns the listening loopback port, or `0` if not started.
    pub fn port() -> u16 {
        PROXY_STATE.get().map(|s| s.port).unwrap_or(0)
    }

    /// Builds an authenticated loopback URL for a poster/backdrop path.
    pub fn image_url(poster_path: String, width: u32) -> String {
        let trimmed = poster_path.trim();
        if trimmed.is_empty() {
            return String::new();
        }
        let lower = trimmed.to_ascii_lowercase();
        if lower.starts_with("http://") || lower.starts_with("https://") {
            return trimmed.to_owned();
        }
        let state = ensure_started();
        let encoded = utf8_percent_encode(trimmed, NON_ALPHANUMERIC).to_string();
        if width > 0 {
            format!(
                "http://127.0.0.1:{}/p/{}/img?path={encoded}&w={width}",
                state.port, state.secret
            )
        } else {
            format!(
                "http://127.0.0.1:{}/p/{}/img?path={encoded}",
                state.port, state.secret
            )
        }
    }

    /// Builds an authenticated loopback URL for a direct video range stream or HLS playlist.
    pub fn media_url(raw_path_or_url: String) -> String {
        let trimmed = raw_path_or_url.trim();
        if trimmed.is_empty() {
            return String::new();
        }
        let state = ensure_started();
        let encoded = utf8_percent_encode(trimmed, NON_ALPHANUMERIC).to_string();
        format!(
            "http://127.0.0.1:{}/p/{}/media?target={encoded}",
            state.port, state.secret
        )
    }
}

fn ensure_started() -> &'static ProxyServerState {
    PROXY_STATE.get_or_init(|| {
        let mut secret_bytes = [0u8; 16];
        rand::thread_rng().fill_bytes(&mut secret_bytes);
        let mut secret = String::with_capacity(32);
        for b in secret_bytes {
            use std::fmt::Write;
            let _ = write!(&mut secret, "{b:02x}");
        }

        let creds = Arc::new(RwLock::new(ProxyCredentials::default()));
        let listener = match TcpListener::bind("127.0.0.1:0") {
            Ok(l) => l,
            Err(_) => {
                return ProxyServerState {
                    port: 0,
                    secret,
                    creds,
                };
            }
        };
        let port = listener.local_addr().map(|a| a.port()).unwrap_or(0);
        let creds_bg = Arc::clone(&creds);
        let secret_bg = secret.clone();

        thread::Builder::new()
            .name("deepsturgeon-media-proxy".to_owned())
            .spawn(move || {
                let agent = ureq::AgentBuilder::new()
                    .timeout_connect(Duration::from_secs(10))
                    .timeout_read(Duration::from_secs(30))
                    .build();

                for stream in listener.incoming().flatten() {
                    let creds_conn = Arc::clone(&creds_bg);
                    let secret_conn = secret_bg.clone();
                    let agent_conn = agent.clone();
                    let _ = thread::Builder::new()
                        .name("deepsturgeon-proxy-req".to_owned())
                        .spawn(move || {
                            handle_connection(stream, &creds_conn, &secret_conn, port, &agent_conn);
                        });
                }
            })
            .ok();

        ProxyServerState {
            port,
            secret,
            creds,
        }
    })
}

fn handle_connection(
    mut stream: TcpStream,
    creds_lock: &Arc<RwLock<ProxyCredentials>>,
    expected_secret: &str,
    port: u16,
    agent: &ureq::Agent,
) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(10)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(30)));

    let mut reader = match stream.try_clone() {
        Ok(cloned) => BufReader::new(cloned),
        Err(_) => return,
    };

    let mut request_line = String::new();
    if reader.read_line(&mut request_line).unwrap_or(0) == 0 {
        return;
    }
    let parts: Vec<&str> = request_line.split_whitespace().collect();
    if parts.len() < 2 {
        let _ = write_simple_error(&mut stream, 400, "Bad Request");
        return;
    }
    let method = parts[0];
    let target_uri = parts[1];
    if method != "GET" && method != "HEAD" {
        let _ = write_simple_error(&mut stream, 405, "Method Not Allowed");
        return;
    }

    let mut req_headers = HashMap::new();
    loop {
        let mut line = String::new();
        if reader.read_line(&mut line).unwrap_or(0) == 0 {
            break;
        }
        let trimmed = line.trim();
        if trimmed.is_empty() {
            break;
        }
        if let Some((k, v)) = trimmed.split_once(':') {
            req_headers.insert(k.trim().to_ascii_lowercase(), v.trim().to_owned());
        }
    }

    let prefix = format!("/p/{expected_secret}/");
    let Some(rest) = target_uri.strip_prefix(&prefix) else {
        let _ = write_simple_error(&mut stream, 403, "Forbidden");
        return;
    };

    let (route, query_raw) = rest.split_once('?').unwrap_or((rest, ""));
    let query = parse_query(query_raw);

    let creds = creds_lock
        .read()
        .map(|g| g.clone())
        .unwrap_or_default();
    if creds.base_url.is_empty() {
        let _ = write_simple_error(&mut stream, 503, "Proxy Not Configured");
        return;
    }

    let upstream_url = match route {
        "img" => {
            let Some(raw_path) = query.get("path") else {
                let _ = write_simple_error(&mut stream, 400, "Missing path");
                return;
            };
            build_upstream_image_url(&creds.base_url, raw_path, query.get("w").map(String::as_str))
        }
        "media" => {
            let Some(raw_target) = query.get("target") else {
                let _ = write_simple_error(&mut stream, 400, "Missing target");
                return;
            };
            build_upstream_media_url(&creds.base_url, raw_target)
        }
        _ => {
            let _ = write_simple_error(&mut stream, 404, "Not Found");
            return;
        }
    };

    // fnOS `/v/api/v1/media/range/...` responds with HTTP 501 to HEAD requests.
    // Emulate HEAD via a 1-byte Range GET so media players probing Content-Length
    // and Accept-Ranges receive a valid 200 OK without downloading the stream.
    if method == "HEAD" && route == "media" {
        let mut probe_req = agent
            .get(&upstream_url)
            .set("User-Agent", USER_AGENT)
            .set("x-trim-client", "web")
            .set("x-trim-client-version", "616")
            .set("Range", "bytes=0-0");
        if !creds.token.is_empty() {
            probe_req = probe_req.set("Authorization", &creds.token);
        }
        if !creds.cookie.is_empty() {
            probe_req = probe_req.set("Cookie", &creds.cookie);
        }

        let probe_resp = match probe_req.call() {
            Ok(resp) => resp,
            Err(ureq::Error::Status(code, resp)) => {
                let status_text = resp.status_text().to_owned();
                let _ = write_simple_error(&mut stream, code, &status_text);
                return;
            }
            Err(_) => {
                let _ = write_simple_error(&mut stream, 502, "Bad Gateway");
                return;
            }
        };

        let probe_status = probe_resp.status();
        let content_type = probe_resp
            .header("content-type")
            .unwrap_or("application/octet-stream")
            .to_owned();
        let total_len = extract_total_length(
            probe_resp.header("file-size"),
            probe_resp.header("content-range"),
            probe_resp.header("content-length"),
            probe_status,
        );
        let accept_ranges = probe_resp.header("accept-ranges").unwrap_or("bytes");
        let mut header_buf = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: {content_type}\r\nAccept-Ranges: {accept_ranges}\r\n"
        );
        if let Some(len) = total_len {
            header_buf.push_str(&format!("Content-Length: {len}\r\n"));
        }
        if let Some(etag) = probe_resp.header("etag") {
            header_buf.push_str(&format!("ETag: {etag}\r\n"));
        }
        header_buf.push_str("Connection: close\r\n\r\n");
        let _ = stream.write_all(header_buf.as_bytes());
        let _ = stream.flush();
        return;
    }

    let mut req = agent
        .request(method, &upstream_url)
        .set("User-Agent", USER_AGENT)
        .set("x-trim-client", "web")
        .set("x-trim-client-version", "616");

    if !creds.token.is_empty() {
        req = req.set("Authorization", &creds.token);
    }
    if !creds.cookie.is_empty() {
        req = req.set("Cookie", &creds.cookie);
    }
    if let Some(range) = req_headers.get("range") {
        req = req.set("Range", range);
    }

    let response = match req.call() {
        Ok(resp) => resp,
        Err(ureq::Error::Status(code, resp)) => {
            let status_text = resp.status_text().to_owned();
            let _ = write_simple_error(&mut stream, code, &status_text);
            return;
        }
        Err(_) => {
            let _ = write_simple_error(&mut stream, 502, "Bad Gateway");
            return;
        }
    };

    let status = response.status();
    let status_text = response.status_text().to_owned();
    let content_type = response
        .header("content-type")
        .unwrap_or("application/octet-stream")
        .to_owned();

    let is_hls_playlist = route == "media"
        && (upstream_url.to_ascii_lowercase().contains(".m3u8")
            || content_type.to_ascii_lowercase().contains("mpegurl"));

    if is_hls_playlist && method == "GET" {
        match response.into_string() {
            Ok(playlist_text) => {
                let rewritten =
                    rewrite_hls_playlist(&playlist_text, &upstream_url, port, expected_secret);
                let bytes = rewritten.as_bytes();
                let header = format!(
                    "HTTP/1.1 {status} {status_text}\r\nContent-Type: application/vnd.apple.mpegurl\r\nContent-Length: {}\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n",
                    bytes.len()
                );
                let _ = stream.write_all(header.as_bytes());
                let _ = stream.write_all(bytes);
                let _ = stream.flush();
            }
            Err(_) => {
                let _ = write_simple_error(&mut stream, 502, "Invalid HLS Playlist");
            }
        }
        return;
    }

    let mut header_buf = format!(
        "HTTP/1.1 {status} {status_text}\r\nContent-Type: {content_type}\r\n"
    );
    for passthrough in [
        "content-length",
        "content-range",
        "accept-ranges",
        "cache-control",
        "etag",
    ] {
        if let Some(val) = response.header(passthrough) {
            header_buf.push_str(&format!("{passthrough}: {val}\r\n"));
        }
    }
    header_buf.push_str("Connection: close\r\n\r\n");

    if stream.write_all(header_buf.as_bytes()).is_err() {
        return;
    }

    if method == "HEAD" {
        let _ = stream.flush();
        return;
    }

    let mut upstream_reader = response.into_reader();
    let mut buf = [0u8; 64 * 1024];
    loop {
        match upstream_reader.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => {
                if stream.write_all(&buf[..n]).is_err() {
                    break;
                }
            }
            Err(_) => break,
        }
    }
    let _ = stream.flush();
}

fn write_simple_error(stream: &mut TcpStream, status: u16, reason: &str) -> std::io::Result<()> {
    let body = format!("{status} {reason}");
    let resp = format!(
        "HTTP/1.1 {status} {reason}\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    stream.write_all(resp.as_bytes())?;
    stream.flush()
}

fn parse_query(query: &str) -> HashMap<String, String> {
    let mut out = HashMap::new();
    for pair in query.split('&') {
        if pair.is_empty() {
            continue;
        }
        let (k, v) = pair.split_once('=').unwrap_or((pair, ""));
        let key = percent_decode_str(k).decode_utf8_lossy().into_owned();
        let val = percent_decode_str(v).decode_utf8_lossy().into_owned();
        out.insert(key, val);
    }
    out
}

pub fn build_upstream_image_url(base_url: &str, path: &str, width: Option<&str>) -> String {
    let base = base_url.trim_end_matches('/');
    let trimmed = path.trim();
    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("http://") || lower.starts_with("https://") {
        return trimmed.to_owned();
    }
    let suffix = if trimmed.contains('?') {
        String::new()
    } else if let Some(w) = width {
        format!("?w={w}")
    } else {
        String::new()
    };

    if trimmed.starts_with("/v/api/v1/sys/img") {
        format!("{base}{trimmed}{suffix}")
    } else if trimmed.starts_with("v/api/v1/sys/img") {
        format!("{base}/{trimmed}{suffix}")
    } else if trimmed.starts_with('/') {
        format!("{base}/v/api/v1/sys/img{trimmed}{suffix}")
    } else {
        format!("{base}/v/api/v1/sys/img/{trimmed}{suffix}")
    }
}

pub fn build_upstream_media_url(base_url: &str, raw_target: &str) -> String {
    let trimmed = raw_target.trim();
    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("http://") || lower.starts_with("https://") {
        return trimmed.to_owned();
    }
    let base = base_url.trim_end_matches('/');
    if trimmed.starts_with('/') {
        format!("{base}{trimmed}")
    } else {
        format!("{base}/{trimmed}")
    }
}

pub fn rewrite_hls_playlist(
    playlist: &str,
    playlist_url: &str,
    port: u16,
    secret: &str,
) -> String {
    let base_parsed = Url::parse(playlist_url).ok();
    let mut out = String::with_capacity(playlist.len() + 256);

    for line in playlist.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            out.push('\n');
            continue;
        }
        if trimmed.starts_with('#') {
            if let Some(rewritten) = rewrite_hls_uri_attribute(trimmed, base_parsed.as_ref(), port, secret) {
                out.push_str(&rewritten);
            } else {
                out.push_str(trimmed);
            }
            out.push('\n');
            continue;
        }

        let resolved = resolve_uri(base_parsed.as_ref(), trimmed);
        let encoded = utf8_percent_encode(&resolved, NON_ALPHANUMERIC).to_string();
        out.push_str(&format!(
            "http://127.0.0.1:{port}/p/{secret}/media?target={encoded}\n"
        ));
    }

    out
}

fn rewrite_hls_uri_attribute(
    line: &str,
    base: Option<&Url>,
    port: u16,
    secret: &str,
) -> Option<String> {
    let marker = "URI=\"";
    let start = line.find(marker)?;
    let value_start = start + marker.len();
    let rest = &line[value_start..];
    let end_rel = rest.find('"')?;
    let raw_uri = &rest[..end_rel];
    let resolved = resolve_uri(base, raw_uri);
    let encoded = utf8_percent_encode(&resolved, NON_ALPHANUMERIC).to_string();
    let proxied = format!("http://127.0.0.1:{port}/p/{secret}/media?target={encoded}");
    Some(format!(
        "{}{}{}",
        &line[..value_start],
        proxied,
        &rest[end_rel..]
    ))
}

fn resolve_uri(base: Option<&Url>, raw: &str) -> String {
    if raw.starts_with("http://") || raw.starts_with("https://") {
        return raw.to_owned();
    }
    if let Some(b) = base
        && let Ok(joined) = b.join(raw)
    {
        return joined.to_string();
    }
    raw.to_owned()
}

pub fn extract_total_length(
    file_size: Option<&str>,
    content_range: Option<&str>,
    content_length: Option<&str>,
    status: u16,
) -> Option<u64> {
    if let Some(size) = file_size.and_then(|v| v.trim().parse::<u64>().ok()) {
        return Some(size);
    }
    if let Some(range) = content_range
        && let Some((_, total_str)) = range.rsplit_once('/')
        && let Ok(total) = total_str.trim().parse::<u64>()
    {
        return Some(total);
    }
    if status == 200
        && let Some(len) = content_length.and_then(|v| v.trim().parse::<u64>().ok())
    {
        return Some(len);
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn image_url_normalization_matches_fnos() {
        assert_eq!(
            build_upstream_image_url("http://192.168.1.2:5666/", "abc/poster.jpg", Some("400")),
            "http://192.168.1.2:5666/v/api/v1/sys/img/abc/poster.jpg?w=400"
        );
        assert_eq!(
            build_upstream_image_url("https://nas.local", "/v/api/v1/sys/img/a.webp", None),
            "https://nas.local/v/api/v1/sys/img/a.webp"
        );
    }

    #[test]
    fn hls_rewrite_proxies_segments_and_subplaylists() {
        let m3u8 = "#EXTM3U\n#EXT-X-MEDIA:TYPE=SUBTITLES,URI=\"subs/zh.m3u8\"\nseg001.ts\n";
        let out = rewrite_hls_playlist(
            m3u8,
            "http://nas.local:5666/hls/123/index.m3u8",
            9876,
            "sec",
        );
        assert!(out.contains("http://127.0.0.1:9876/p/sec/media?target="));
        assert!(out.contains("seg001"));
        assert!(out.contains("zh%2Em3u8") || out.contains("zh.m3u8"));
    }

    #[test]
    fn head_emulation_extracts_total_length_from_fnos_headers() {
        assert_eq!(
            extract_total_length(Some("4932819200"), Some("bytes 0-0/4932819200"), Some("1"), 206),
            Some(4_932_819_200)
        );
        assert_eq!(
            extract_total_length(None, Some("bytes 0-0/1234567"), Some("1"), 206),
            Some(1_234_567)
        );
        assert_eq!(
            extract_total_length(None, Some("bytes 0-0/*"), Some("1"), 206),
            None
        );
        assert_eq!(
            extract_total_length(None, None, Some("98765"), 200),
            Some(98_765)
        );
    }
}
