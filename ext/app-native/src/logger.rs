//! Structured file + stderr logger for DeepSturgeon (`AppLogger` nshm module).
//!
//! Captures:
//! 1. Rust `log::info!` / `log::warn!` / `log::error!` / `log::debug!` from
//!    `app_native`, `nsh_erika`, `erika`, `nsh_platform_linux`, and `js`.
//! 2. Structured logs sent from TypeScript (`AppLogger.log(level, tag, message)`).
//!
//! Writes timestamped lines to `${XDG_DATA_HOME:-$HOME/.local/share}/io.deepsturgeon.cinema/deepsturgeon.log`
//! (or `DEEPSTURGEON_LOG_FILE` if set), rotating automatically at 5 MiB, and mirrors
//! key lines to `stderr`.

use nsh_core::prelude::*;
use std::fs::{self, File, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_LOG_BYTES: u64 = 5 * 1024 * 1024;

struct FileLogSink {
    path: PathBuf,
    file: Mutex<Option<File>>,
}

static SINK: OnceLock<FileLogSink> = OnceLock::new();
static RUST_LOGGER: RustLogBridge = RustLogBridge;

struct RustLogBridge;

impl log::Log for RustLogBridge {
    fn enabled(&self, metadata: &log::Metadata<'_>) -> bool {
        let level = metadata.level();
        if level <= log::Level::Warn {
            return true;
        }
        let target = metadata.target();
        target.starts_with("app_native")
            || target.starts_with("nsh_erika")
            || target.starts_with("erika")
            || target.starts_with("nsh_platform_linux")
            || target == "js"
    }

    fn log(&self, record: &log::Record<'_>) {
        if !self.enabled(record.metadata()) {
            return;
        }
        let level = match record.level() {
            log::Level::Error => "ERROR",
            log::Level::Warn => "WARN",
            log::Level::Info => "INFO",
            log::Level::Debug => "DEBUG",
            log::Level::Trace => "TRACE",
        };
        write_line(level, record.target(), &format!("{}", record.args()));
    }

    fn flush(&self) {
        if let Some(sink) = SINK.get()
            && let Ok(mut guard) = sink.file.lock()
            && let Some(file) = guard.as_mut()
        {
            let _ = file.flush();
        }
    }
}

fn resolve_log_path() -> PathBuf {
    if let Ok(explicit) = std::env::var("DEEPSTURGEON_LOG_FILE")
        && !explicit.trim().is_empty()
    {
        return PathBuf::from(explicit.trim());
    }
    if let Ok(xdg) = std::env::var("XDG_DATA_HOME")
        && !xdg.trim().is_empty()
    {
        return PathBuf::from(xdg.trim())
            .join("io.deepsturgeon.cinema")
            .join("deepsturgeon.log");
    }
    if let Ok(home) = std::env::var("HOME")
        && !home.trim().is_empty()
    {
        return PathBuf::from(home.trim())
            .join(".local/share/io.deepsturgeon.cinema/deepsturgeon.log");
    }
    PathBuf::from("/tmp/deepsturgeon.log")
}

fn open_log_file(path: &Path) -> Option<File> {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(meta) = fs::metadata(path)
        && meta.len() > MAX_LOG_BYTES
    {
        let backup = path.with_extension("log.1");
        let _ = fs::rename(path, backup);
    }
    OpenOptions::new().create(true).append(true).open(path).ok()
}

fn format_timestamp() -> String {
    let dur = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    let total_secs = dur.as_secs();
    let millis = dur.subsec_millis();
    let secs_of_day = total_secs % 86_400;
    let hours = secs_of_day / 3600;
    let mins = (secs_of_day % 3600) / 60;
    let secs = secs_of_day % 60;
    format!("{hours:02}:{mins:02}:{secs:02}.{millis:03}Z")
}

/// Ensures the file sink and Rust `log` facade are initialized (idempotent).
pub fn ensure_initialized() -> PathBuf {
    let sink = SINK.get_or_init(|| {
        let path = resolve_log_path();
        let file = open_log_file(&path);
        FileLogSink {
            path,
            file: Mutex::new(file),
        }
    });
    if log::set_logger(&RUST_LOGGER).is_ok() {
        log::set_max_level(log::LevelFilter::Info);
        write_line(
            "INFO",
            "app_native::logger",
            &format!("Logger initialized -> {}", sink.path.display()),
        );
    }
    sink.path.clone()
}

/// Writes one structured log line to the log file and mirrors it to stderr.
pub fn write_line(level: &str, tag: &str, message: &str) {
    let sink = SINK.get_or_init(|| {
        let path = resolve_log_path();
        let file = open_log_file(&path);
        FileLogSink {
            path,
            file: Mutex::new(file),
        }
    });
    let line = format!("[{}][{}][{}] {}\n", format_timestamp(), level, tag, message);
    eprint!("{line}");
    if let Ok(mut guard) = sink.file.lock() {
        if guard.is_none() {
            *guard = open_log_file(&sink.path);
        }
        if let Some(file) = guard.as_mut() {
            let _ = file.write_all(line.as_bytes());
            let _ = file.flush();
        }
    }
}

/// Structured diagnostics logger exported to TSX (`import { AppLogger } from "app-native"`).
#[module]
pub struct AppLogger;

#[module]
impl AppLogger {
    /// Initializes file logging and Rust `log` bridge; returns the log file path.
    pub fn init() -> String {
        ensure_initialized().to_string_lossy().into_owned()
    }

    /// Returns the active log file path.
    pub fn log_path() -> String {
        ensure_initialized().to_string_lossy().into_owned()
    }

    /// Writes a log line from TypeScript (`level`: INFO/WARN/ERROR/DEBUG).
    pub fn log(level: String, tag: String, message: String) {
        let _ = ensure_initialized();
        let normalized = match level.trim().to_ascii_uppercase().as_str() {
            "ERROR" | "ERR" => "ERROR",
            "WARN" | "WARNING" => "WARN",
            "DEBUG" => "DEBUG",
            _ => "INFO",
        };
        write_line(normalized, tag.trim(), message.trim());
    }

    /// Returns the last `max_lines` lines of the log file for in-app diagnostics.
    pub fn tail(max_lines: u32) -> String {
        let path = ensure_initialized();
        let Ok(content) = fs::read_to_string(&path) else {
            return String::new();
        };
        let limit = (max_lines as usize).clamp(1, 500);
        let lines: Vec<&str> = content.lines().collect();
        let start = lines.len().saturating_sub(limit);
        lines[start..].join("\n")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn format_timestamp_produces_fixed_width_utc_string() {
        let ts = format_timestamp();
        assert_eq!(ts.len(), 13);
        assert!(ts.ends_with('Z'));
    }
}
