//! Authenticated password encryption vault using AES-256-GCM + HKDF-SHA256
//! with versioned DSPW binary envelopes and zeroization of sensitive memory.

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use hkdf::Hkdf;
use nsh_core::prelude::*;
use rand::RngCore;
use sha2::Sha256;
use zeroize::Zeroize;

const MAGIC: &[u8; 4] = b"DSPW";
const VERSION: u8 = 0x01;
const ALGORITHM: u8 = 0x01;
const SALT_LEN: usize = 16;
const NONCE_LEN: usize = 12;
const TAG_LEN: usize = 16;
const MAX_CIPHERTEXT_LEN: usize = 16 * 1024;
const HKDF_INFO: &[u8] = b"deepsturgeon-password-v1";
const APP_MASTER_SEED: &[u8] = b"DeepSturgeon::AbyssVault::2026::7E9C4B1A-F302-4B6D-8E55";

/// Secure credential vault backed by AES-256-GCM and HKDF-SHA256.
#[module]
pub struct PasswordVault;

#[module]
impl PasswordVault {
    /// Encrypts `plaintext` into a Base64URL (no-padding) DSPW envelope.
    pub fn encrypt(plaintext: String) -> String {
        encrypt_password(&plaintext).unwrap_or_default()
    }

    /// Decrypts a DSPW envelope back to UTF-8 plaintext, or `null` if tampered/invalid.
    pub fn decrypt(envelope: String) -> Option<String> {
        decrypt_password(&envelope).ok()
    }
}

fn machine_binding_material() -> Vec<u8> {
    let mut ikm = Vec::with_capacity(128);
    ikm.extend_from_slice(APP_MASTER_SEED);
    if let Ok(user) = std::env::var("USER").or_else(|_| std::env::var("USERNAME")) {
        ikm.push(0x1f);
        ikm.extend_from_slice(user.as_bytes());
    }
    if let Ok(home) = std::env::var("HOME").or_else(|_| std::env::var("USERPROFILE")) {
        ikm.push(0x1f);
        ikm.extend_from_slice(home.as_bytes());
    }
    ikm
}

fn derive_key(salt: &[u8]) -> Result<[u8; 32], &'static str> {
    let mut ikm = machine_binding_material();
    let hk = Hkdf::<Sha256>::new(Some(salt), &ikm);
    ikm.zeroize();
    let mut okm = [0u8; 32];
    hk.expand(HKDF_INFO, &mut okm)
        .map_err(|_| "hkdf expand failed")?;
    Ok(okm)
}

pub fn encrypt_password(plaintext: &str) -> Result<String, &'static str> {
    let mut salt = [0u8; SALT_LEN];
    let mut nonce_bytes = [0u8; NONCE_LEN];
    let mut rng = rand::thread_rng();
    rng.fill_bytes(&mut salt);
    rng.fill_bytes(&mut nonce_bytes);

    let mut key = derive_key(&salt)?;
    let cipher = Aes256Gcm::new_from_slice(&key).map_err(|_| "cipher init failed")?;
    key.zeroize();

    let mut plain_bytes = plaintext.as_bytes().to_vec();
    let encrypted = cipher
        .encrypt(Nonce::from_slice(&nonce_bytes), plain_bytes.as_ref())
        .map_err(|_| "encryption failed");
    plain_bytes.zeroize();
    let mut combined = encrypted?;

    if combined.len() < TAG_LEN {
        salt.zeroize();
        nonce_bytes.zeroize();
        combined.zeroize();
        return Err("invalid ciphertext");
    }

    let ciphertext_len = combined.len() - TAG_LEN;
    let mut envelope = Vec::with_capacity(8 + SALT_LEN + NONCE_LEN + 4 + combined.len());
    envelope.extend_from_slice(MAGIC);
    envelope.push(VERSION);
    envelope.push(ALGORITHM);
    envelope.push(SALT_LEN as u8);
    envelope.push(NONCE_LEN as u8);
    envelope.extend_from_slice(&salt);
    envelope.extend_from_slice(&nonce_bytes);
    envelope.extend_from_slice(&(ciphertext_len as u32).to_be_bytes());
    envelope.extend_from_slice(&combined);

    let encoded = URL_SAFE_NO_PAD.encode(&envelope);
    salt.zeroize();
    nonce_bytes.zeroize();
    combined.zeroize();
    envelope.zeroize();
    Ok(encoded)
}

pub fn decrypt_password(encoded: &str) -> Result<String, &'static str> {
    let mut envelope = URL_SAFE_NO_PAD
        .decode(encoded.as_bytes())
        .map_err(|_| "invalid base64 envelope")?;

    let min_len = 8 + SALT_LEN + NONCE_LEN + 4 + TAG_LEN;
    if envelope.len() < min_len
        || &envelope[0..4] != MAGIC
        || envelope[4] != VERSION
        || envelope[5] != ALGORITHM
        || envelope[6] as usize != SALT_LEN
        || envelope[7] as usize != NONCE_LEN
    {
        envelope.zeroize();
        return Err("unsupported envelope header");
    }

    let mut cursor = 8;
    let mut salt = [0u8; SALT_LEN];
    salt.copy_from_slice(&envelope[cursor..cursor + SALT_LEN]);
    cursor += SALT_LEN;

    let mut nonce_bytes = [0u8; NONCE_LEN];
    nonce_bytes.copy_from_slice(&envelope[cursor..cursor + NONCE_LEN]);
    cursor += NONCE_LEN;

    let ct_len = u32::from_be_bytes([
        envelope[cursor],
        envelope[cursor + 1],
        envelope[cursor + 2],
        envelope[cursor + 3],
    ]) as usize;
    cursor += 4;

    if ct_len > MAX_CIPHERTEXT_LEN || envelope.len() != min_len + ct_len {
        salt.zeroize();
        nonce_bytes.zeroize();
        envelope.zeroize();
        return Err("invalid envelope length");
    }

    let payload = &envelope[cursor..cursor + ct_len + TAG_LEN];
    let mut key = derive_key(&salt)?;
    let cipher = Aes256Gcm::new_from_slice(&key).map_err(|_| "cipher init failed")?;
    key.zeroize();

    let decrypted = cipher
        .decrypt(Nonce::from_slice(&nonce_bytes), payload)
        .map_err(|_| "authentication failed");

    salt.zeroize();
    nonce_bytes.zeroize();
    envelope.zeroize();

    let mut plain_bytes = decrypted?;
    let result = String::from_utf8(plain_bytes.clone()).map_err(|_| "invalid utf8");
    plain_bytes.zeroize();
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_encrypt_decrypt() {
        let secret = "S3cur3#DeepSturgeon!2026";
        let envelope = encrypt_password(secret).expect("encrypt");
        assert!(!envelope.contains(secret));
        let recovered = decrypt_password(&envelope).expect("decrypt");
        assert_eq!(recovered, secret);
    }

    #[test]
    fn tampered_envelope_is_rejected() {
        let envelope = encrypt_password("top-secret").expect("encrypt");
        let mut bytes = URL_SAFE_NO_PAD.decode(&envelope).unwrap();
        let last = bytes.len() - 1;
        bytes[last] ^= 0xFF;
        let tampered = URL_SAFE_NO_PAD.encode(bytes);
        assert!(decrypt_password(&tampered).is_err());
    }
}
