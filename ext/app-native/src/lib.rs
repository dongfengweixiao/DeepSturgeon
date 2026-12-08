//! DeepSturgeon (潜鲟影视) native Rust `nshm` crate.
//!
//! Exports four clean native modules to TSX (`import { ... } from "app-native"`):
//! - `FnAuth`: FnOfficial `Authx` signing & MD5 hashing
//! - `PasswordVault`: AES-256-GCM + HKDF-SHA256 credential encryption with zeroize
//! - `MediaProxy`: Loopback HTTP proxy injecting Auth/Cookie + Range 206 + HLS rewrite
//! - `ExternalPlayer`: Local `mpv` detection and detached playback launcher

mod auth;
mod crypto;
mod launcher;
mod proxy;

use auth::FnAuth;
use crypto::PasswordVault;
use launcher::ExternalPlayer;
use nsh_core::prelude::*;
use proxy::MediaProxy;

/// Registers DeepSturgeon's native modules under `"app-native"`.
#[native_module("app-native")]
fn native(registry: &mut Registry) {
    registry
        .module::<FnAuth>()
        .module::<PasswordVault>()
        .module::<MediaProxy>()
        .module::<ExternalPlayer>();
}
