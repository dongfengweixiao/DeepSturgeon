//! FnOfficial `Authx` request signing and MD5 hashing helpers.

use md5::{Digest, Md5};
use nsh_core::prelude::*;
use rand::Rng;
use std::collections::BTreeMap;
use std::time::{SystemTime, UNIX_EPOCH};

const FN_API_KEY: &str = "NDzZTVxnRKP8Z0jXg1VAMonaG8akvh";
const FN_API_SECRET: &str = "16CCEB3D-AB42-077D-36A1-F355324E4237";

/// Authentication & signing module for FnOfficial (飞牛影视) HTTP APIs.
#[module]
pub struct FnAuth;

#[module]
impl FnAuth {
    /// Computes the lowercase hexadecimal MD5 digest of `input`.
    pub fn md5_hex(input: String) -> String {
        compute_md5_hex(input.as_bytes())
    }

    /// Generates the `Authx` header value (`nonce=...&timestamp=...&sign=...`)
    /// matching the FnOfficial single-layer signature specification.
    pub fn build_authx(
        path: String,
        query_json: Option<String>,
        body_json: Option<String>,
    ) -> String {
        let mut rng = rand::thread_rng();
        let nonce = rng.gen_range(100_000u32..1_000_000u32).to_string();
        let timestamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0)
            .to_string();

        build_authx_deterministic(&path, query_json.as_deref(), body_json.as_deref(), &nonce, &timestamp)
    }
}

pub fn compute_md5_hex(bytes: &[u8]) -> String {
    let digest = Md5::digest(bytes);
    let mut out = String::with_capacity(32);
    for b in digest {
        use std::fmt::Write;
        let _ = write!(&mut out, "{b:02x}");
    }
    out
}

fn build_data_md5(query_json: Option<&str>, body_json: Option<&str>) -> String {
    if let Some(body) = body_json
        && !body.is_empty()
    {
        return compute_md5_hex(body.as_bytes());
    }

    if let Some(query) = query_json
        && !query.is_empty()
        && let Ok(serde_json::Value::Object(map)) = serde_json::from_str::<serde_json::Value>(query)
    {
        let mut sorted = BTreeMap::new();
        for (k, v) in map {
            match v {
                serde_json::Value::Null => {}
                serde_json::Value::String(s) => {
                    sorted.insert(k, s);
                }
                other => {
                    sorted.insert(k, other.to_string());
                }
            }
        }
        let joined = sorted
            .into_iter()
            .map(|(k, v)| format!("{k}={v}"))
            .collect::<Vec<_>>()
            .join("&");
        return compute_md5_hex(joined.as_bytes());
    }

    compute_md5_hex(b"")
}

pub fn build_authx_deterministic(
    raw_path: &str,
    query_json: Option<&str>,
    body_json: Option<&str>,
    nonce: &str,
    timestamp: &str,
) -> String {
    let resolved_path = if raw_path.starts_with("http://") || raw_path.starts_with("https://") {
        url::Url::parse(raw_path)
            .map(|u| u.path().to_owned())
            .unwrap_or_else(|_| raw_path.to_owned())
    } else {
        raw_path.to_owned()
    };

    let data_md5 = build_data_md5(query_json, body_json);
    let payload = format!(
        "{FN_API_KEY}_{resolved_path}_{nonce}_{timestamp}_{data_md5}_{FN_API_SECRET}"
    );
    let sign = compute_md5_hex(payload.as_bytes());
    format!("nonce={nonce}&timestamp={timestamp}&sign={sign}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn md5_matches_rfc1321() {
        assert_eq!(
            compute_md5_hex(b""),
            "d41d8cd98f00b204e9800998ecf8427e"
        );
        assert_eq!(
            compute_md5_hex(b"hello"),
            "5d41402abc4b2a76b9719d911017c592"
        );
    }

    #[test]
    fn authx_sorts_query_parameters() {
        let a = build_authx_deterministic(
            "/v/api/v1/search/list",
            Some(r#"{"z":"2","a":"1"}"#),
            None,
            "123456",
            "1700000000000",
        );
        let b = build_authx_deterministic(
            "/v/api/v1/search/list",
            Some(r#"{"a":"1","z":"2"}"#),
            None,
            "123456",
            "1700000000000",
        );
        assert_eq!(a, b);
        assert!(a.starts_with("nonce=123456&timestamp=1700000000000&sign="));
    }

    #[test]
    fn authx_prefers_body_when_present() {
        let header = build_authx_deterministic(
            "/v/api/v1/login",
            None,
            Some(r#"{"username":"alice"}"#),
            "654321",
            "1700000000001",
        );
        let expected_data_md5 = compute_md5_hex(br#"{"username":"alice"}"#);
        let expected_sign = compute_md5_hex(
            format!("{FN_API_KEY}_/v/api/v1/login_654321_1700000000001_{expected_data_md5}_{FN_API_SECRET}")
                .as_bytes(),
        );
        assert_eq!(
            header,
            format!("nonce=654321&timestamp=1700000000001&sign={expected_sign}")
        );
    }
}
