//! Wording helpers, matching the TypeScript exactly so both games say the same thing.

const SUBSCRIPTS: [char; 10] = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];

/// Writes digits as subscripts, as in H₂O.
pub fn sub(text: &str) -> String {
    text.chars().map(|c| c.to_digit(10).map_or(c, |d| SUBSCRIPTS[d as usize])).collect()
}

/// "1 proton", "2 protons".
pub fn plural(n: i64, word: &str) -> String {
    format!("{n} {word}{}", if n == 1 { "" } else { "s" })
}

/// Lists numbers as "18 or 20" or "20, 22 or 24".
pub fn list_or(values: &[u32]) -> String {
    match values.len() {
        0 => String::new(),
        1 => values[0].to_string(),
        n => format!(
            "{} or {}",
            values[..n - 1].iter().map(u32::to_string).collect::<Vec<_>>().join(", "),
            values[n - 1]
        ),
    }
}

/// Joins words as "a", "a and b" or "a, b and c".
pub fn and_list(words: &[String]) -> String {
    match words.len() {
        0 => String::new(),
        1 => words[0].clone(),
        n => format!("{} and {}", words[..n - 1].join(", "), words[n - 1]),
    }
}

/// Like JavaScript's `+n.toPrecision(2)` printed with `String()`: two significant figures, no trailing zeros.
fn two_figures(n: f64) -> String {
    if n == 0.0 {
        return "0".into();
    }
    let e = n.abs().log10().floor() as i32;
    let scale = 10f64.powi(1 - e);
    // toPrecision rounds a tie up (away from zero for positive numbers).
    let mut digits = (n * scale + 0.5).floor();
    let mut e = e;
    if digits >= 100.0 {
        digits /= 10.0;
        e += 1;
    }
    let value = digits / 10f64.powi(1 - e);
    let mut s = format!("{:.*}", (1 - e).max(0) as usize, value);
    if s.contains('.') {
        s = s.trim_end_matches('0').trim_end_matches('.').to_string();
    }
    s
}

/// Like `Math.round(n).toLocaleString('en')`: a whole number with thousands separators.
fn grouped(n: f64) -> String {
    let digits = format!("{}", (n + 0.5).floor() as u128);
    let mut out = String::new();
    for (i, c) in digits.chars().enumerate() {
        if i > 0 && (digits.len() - i) % 3 == 0 {
            out.push(',');
        }
        out.push(c);
    }
    out
}

fn round(n: f64) -> String {
    if n >= 100.0 {
        grouped(n)
    } else {
        two_figures(n)
    }
}

/// A half-life in words, such as "4.5 billion years" or "0.58 milliseconds".
pub fn half_life_text(seconds: f64) -> String {
    const YEAR: f64 = 31_557_600.0;
    let units: [(f64, &str); 8] = [
        (YEAR * 1e9, "billion years"),
        (YEAR * 1e6, "million years"),
        (YEAR, "years"),
        (86_400.0, "days"),
        (3_600.0, "hours"),
        (60.0, "minutes"),
        (1.0, "seconds"),
        (1e-3, "milliseconds"),
    ];
    if seconds >= YEAR * 1e12 {
        return format!("{} billion billion years", round(seconds / YEAR / 1e18));
    }
    for (size, word) in units {
        if seconds >= size {
            return format!("{} {word}", round(seconds / size));
        }
    }
    format!("{} microseconds", round(seconds * 1e6))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn wording() {
        assert_eq!(sub("C2H6O"), "C₂H₆O");
        assert_eq!(list_or(&[18, 20]), "18 or 20");
        assert_eq!(list_or(&[20, 22, 24]), "20, 22 or 24");
        assert_eq!(and_list(&["a".into(), "b".into(), "c".into()]), "a, b and c");
        assert_eq!(two_figures(4.47), "4.5");
        assert_eq!(two_figures(0.58), "0.58");
        assert_eq!(two_figures(1.0), "1");
        assert_eq!(two_figures(99.96), "100");
        assert_eq!(grouped(1234567.4), "1,234,567");
    }
}
