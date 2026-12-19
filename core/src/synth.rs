//! Renders the sound recipes in data/sounds.json to WAV bytes, for the app.
//! The web game plays the same recipes live with the Web Audio API (src/sound.ts); this follows the same
//! envelopes, slides, waveforms and low-pass noise, so both sound alike.
use serde::Deserialize;
use std::collections::HashMap;
use std::f64::consts::PI;
use std::sync::OnceLock;

pub const SAMPLE_RATE: u32 = 22_050;
const MASTER: f64 = 0.6;
const FLOOR: f64 = 0.0001;

#[derive(Deserialize, Clone, Debug)]
pub struct Part {
    #[serde(default)]
    pub noise: bool,
    #[serde(default)]
    pub freq: f64,
    pub to: Option<f64>,
    pub dur: f64,
    #[serde(rename = "type")]
    pub wave: Option<String>,
    pub vol: Option<f64>,
    pub delay: Option<f64>,
    pub cutoff: Option<f64>,
}

#[derive(Deserialize)]
struct SoundsFile {
    sounds: HashMap<String, Vec<Part>>,
}

pub fn recipes() -> &'static HashMap<String, Vec<Part>> {
    static R: OnceLock<HashMap<String, Vec<Part>>> = OnceLock::new();
    R.get_or_init(|| {
        serde_json::from_str::<SoundsFile>(include_str!("../../data/sounds.json"))
            .expect("data/sounds.json is valid")
            .sounds
    })
}

/// An exponential ramp from `a` to `b` as `x` goes from 0 to 1, as Web Audio does.
fn exp_ramp(a: f64, b: f64, x: f64) -> f64 {
    a * (b / a).powf(x.clamp(0.0, 1.0))
}

fn envelope(t: f64, dur: f64, vol: f64) -> f64 {
    let attack = (dur / 4.0).min(0.01);
    if t < 0.0 || t > dur {
        0.0
    } else if t < attack {
        exp_ramp(FLOOR, vol, t / attack)
    } else {
        exp_ramp(vol, FLOOR, (t - attack) / (dur - attack))
    }
}

fn wave(kind: &str, phase: f64) -> f64 {
    let x = phase.fract();
    match kind {
        "square" => {
            if x < 0.5 {
                1.0
            } else {
                -1.0
            }
        }
        "sawtooth" => 2.0 * x - 1.0,
        "triangle" => 1.0 - 4.0 * (x - 0.5).abs(),
        _ => (2.0 * PI * x).sin(),
    }
}

/// Mixes a recipe into samples from -1 to 1. `pitch` scales every frequency.
pub fn render(parts: &[Part], pitch: f64) -> Vec<f64> {
    let rate = SAMPLE_RATE as f64;
    let end = parts.iter().map(|p| p.delay.unwrap_or(0.0) + p.dur).fold(0.0, f64::max) + 0.03;
    let mut out = vec![0.0; (end * rate) as usize];
    let mut seed: u32 = 0x9e37_79b9;
    for part in parts {
        let start = (part.delay.unwrap_or(0.0) * rate) as usize;
        let len = ((part.dur + 0.02) * rate) as usize;
        let vol = part.vol.unwrap_or(0.2);
        let mut phase = 0.0;
        // A two-pole low-pass filter for noise (the Web Audio default Q).
        let (mut x1, mut x2, mut y1, mut y2) = (0.0, 0.0, 0.0, 0.0);
        let coeffs = part.cutoff.map(|fc| {
            let w = 2.0 * PI * fc.min(rate * 0.45) / rate;
            let alpha = w.sin() / (2.0 * std::f64::consts::FRAC_1_SQRT_2);
            let a0 = 1.0 + alpha;
            let b1 = (1.0 - w.cos()) / a0;
            (b1 / 2.0, b1, b1 / 2.0, -2.0 * w.cos() / a0, (1.0 - alpha) / a0)
        });
        for i in 0..len {
            let Some(slot) = out.get_mut(start + i) else { break };
            let t = i as f64 / rate;
            let sample = if part.noise {
                seed ^= seed << 13;
                seed ^= seed >> 17;
                seed ^= seed << 5;
                let x = seed as f64 / u32::MAX as f64 * 2.0 - 1.0;
                match coeffs {
                    Some((b0, b1, b2, a1, a2)) => {
                        let y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
                        (x2, x1, y2, y1) = (x1, x, y1, y);
                        y
                    }
                    None => x,
                }
            } else {
                let f = match part.to {
                    Some(to) if to > 0.0 => exp_ramp(part.freq, to, t / part.dur),
                    _ => part.freq,
                } * pitch;
                phase += f / rate;
                wave(part.wave.as_deref().unwrap_or("sine"), phase)
            };
            *slot += sample * envelope(t, part.dur, vol);
        }
    }
    // The web game runs through a compressor; a soft clip keeps loud mixes in range here.
    out.iter_mut().for_each(|s| *s = (*s * MASTER * 1.4).tanh() / 1.4);
    out
}

/// A 16-bit mono WAV file.
pub fn wav(samples: &[f64]) -> Vec<u8> {
    let data_len = (samples.len() * 2) as u32;
    let mut b = Vec::with_capacity(44 + data_len as usize);
    b.extend_from_slice(b"RIFF");
    b.extend_from_slice(&(36 + data_len).to_le_bytes());
    b.extend_from_slice(b"WAVEfmt ");
    b.extend_from_slice(&16u32.to_le_bytes());
    b.extend_from_slice(&1u16.to_le_bytes());
    b.extend_from_slice(&1u16.to_le_bytes());
    b.extend_from_slice(&SAMPLE_RATE.to_le_bytes());
    b.extend_from_slice(&(SAMPLE_RATE * 2).to_le_bytes());
    b.extend_from_slice(&2u16.to_le_bytes());
    b.extend_from_slice(&16u16.to_le_bytes());
    b.extend_from_slice(b"data");
    b.extend_from_slice(&data_len.to_le_bytes());
    for s in samples {
        b.extend_from_slice(&((s.clamp(-1.0, 1.0) * 32767.0) as i16).to_le_bytes());
    }
    b
}

pub fn base64(bytes: &[u8]) -> String {
    const ABC: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut s = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let n = chunk.iter().enumerate().fold(0u32, |n, (i, &c)| n | (c as u32) << (16 - 8 * i));
        for i in 0..4 {
            if i <= chunk.len() {
                s.push(ABC[(n >> (18 - 6 * i) & 63) as usize] as char);
            } else {
                s.push('=');
            }
        }
    }
    s
}

/// The named sound as a base64 WAV file, or an error naming the unknown sound.
pub fn sound_wav(name: &str, pitch: f64) -> Result<String, String> {
    let parts = recipes().get(name).ok_or_else(|| format!("There is no sound called {name}."))?;
    Ok(base64(&wav(&render(parts, pitch))))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_sound_renders_audible_and_in_range() {
        for (name, parts) in recipes() {
            let s = render(parts, 1.0);
            let peak = s.iter().fold(0.0f64, |m, x| m.max(x.abs()));
            assert!(peak > 0.01 && peak <= 1.0, "{name} peak {peak}");
        }
    }

    #[test]
    fn wav_header_and_base64() {
        let w = wav(&[0.0, 1.0]);
        assert_eq!(&w[0..4], b"RIFF");
        assert_eq!(w.len(), 48);
        assert_eq!(base64(b"Man"), "TWFu");
        assert_eq!(base64(b"Ma"), "TWE=");
        assert_eq!(base64(b"M"), "TQ==");
        assert!(sound_wav("nope", 1.0).is_err());
    }
}
