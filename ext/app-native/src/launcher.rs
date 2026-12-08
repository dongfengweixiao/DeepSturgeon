//! External mpv player detection and detached launcher (Linux/macOS/Windows).

use nsh_core::prelude::*;
use serde::Serialize;
use std::collections::HashMap;
use std::process::{Command, Stdio};

#[derive(Serialize)]
struct LaunchResponse {
    launched: bool,
    pid: Option<u32>,
    message: String,
}

/// Detects and launches external native video players such as `mpv`.
#[module]
pub struct ExternalPlayer;

#[module]
impl ExternalPlayer {
    /// Checks whether `mpv` (or a custom binary path) is executable and returns
    /// its version line, or an empty string if unavailable.
    pub fn detect_mpv(binary_path: String) -> String {
        let bin = resolve_binary(&binary_path);
        match Command::new(bin)
            .arg("--version")
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .output()
        {
            Ok(out) if out.status.success() => String::from_utf8_lossy(&out.stdout)
                .lines()
                .next()
                .unwrap_or("mpv")
                .trim()
                .to_owned(),
            _ => String::new(),
        }
    }

    /// Launches `mpv` detached with authentication headers, title, and start offset.
    /// Returns a JSON string `{ launched, pid?, message }`.
    pub fn launch_mpv(
        binary_path: String,
        url: String,
        title: String,
        start_seconds: u32,
        headers_json: String,
    ) -> String {
        let bin = resolve_binary(&binary_path);
        let mut cmd = Command::new(bin);
        cmd.arg("--force-window=immediate")
            .arg("--keep-open=no")
            .arg(format!("--title={title}"));

        if start_seconds > 0 {
            cmd.arg(format!("--start={start_seconds}"));
        }

        if let Ok(headers) = serde_json::from_str::<HashMap<String, String>>(&headers_json) {
            let fields: Vec<String> = headers
                .into_iter()
                .filter(|(k, v)| !k.trim().is_empty() && !v.trim().is_empty())
                .map(|(k, v)| format!("{k}: {v}"))
                .collect();
            if !fields.is_empty() {
                cmd.arg(format!("--http-header-fields={}", fields.join(",")));
            }
        }

        cmd.arg(&url)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());

        let resp = match cmd.spawn() {
            Ok(child) => LaunchResponse {
                launched: true,
                pid: Some(child.id()),
                message: format!("已使用 {bin} 外部播放器打开"),
            },
            Err(err) => LaunchResponse {
                launched: false,
                pid: None,
                message: format!("启动外部播放器 {bin} 失败：{err}"),
            },
        };

        serde_json::to_string(&resp).unwrap_or_else(|_| {
            r#"{"launched":false,"pid":null,"message":"序列化启动结果失败"}"#.to_owned()
        })
    }
}

fn resolve_binary(binary_path: &str) -> &str {
    let trimmed = binary_path.trim();
    if trimmed.is_empty() { "mpv" } else { trimmed }
}
