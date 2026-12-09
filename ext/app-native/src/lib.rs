//! DeepSturgeon (潜鲟影视) native Rust `nshm` crate.
//!
//! Exports clean native modules & components to TSX (`import { ... } from "app-native"`):
//! - `FnAuth`: FnOfficial `Authx` signing & MD5 hashing
//! - `PasswordVault`: AES-256-GCM + HKDF-SHA256 credential encryption with zeroize
//! - `MediaProxy`: Loopback HTTP proxy injecting Auth/Cookie + Range 206 + HEAD emulation + HLS rewrite
//! - `ExternalPlayer`: Local `mpv` detection and detached playback launcher
//! - `ErikaEngine` & `ErikaPlayerView`: Hardware-accelerated `nsh-erika` video player (Linux/Windows)

mod auth;
mod crypto;
mod erika_view;
mod launcher;
mod logger;
mod proxy;

use auth::FnAuth;
use crypto::PasswordVault;
use erika_view::{ErikaEngine, ErikaPlayerView};
use launcher::ExternalPlayer;
use logger::AppLogger;
use nsh_core::prelude::*;
use proxy::MediaProxy;

/// Registers DeepSturgeon's native modules and components under `"app-native"`.
#[native_module("app-native")]
fn native(registry: &mut Registry) {
    logger::ensure_initialized();
    registry
        .module::<AppLogger>()
        .module::<FnAuth>()
        .module::<PasswordVault>()
        .module::<MediaProxy>()
        .module::<ExternalPlayer>()
        .module::<ErikaEngine>()
        .register::<ErikaPlayerView>();
}

#[cfg(target_os = "linux")]
#[native_components(linux)]
fn register_components_linux(components: &nsh_erika::PlatformComponents) {
    logger::ensure_initialized();
    logger::write_line("INFO", "app_native", "Registering nsh-erika Linux native component (erika.video)");
    nsh_erika::register(components);
}

#[cfg(target_os = "windows")]
#[native_components(windows)]
fn register_components_windows(components: &nsh_erika::PlatformComponents) {
    nsh_erika::register(components);
}
