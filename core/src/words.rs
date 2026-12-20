//! On-screen text from data/text.json, the same file the web game reads with `t()` in src/text.ts.
use serde_json::Value;
use std::sync::OnceLock;

fn text() -> &'static Value {
    static T: OnceLock<Value> = OnceLock::new();
    T.get_or_init(|| serde_json::from_str(include_str!("../../data/text.json")).expect("data/text.json is valid"))
}

fn find(key: &str) -> &'static Value {
    key.split('.')
        .try_fold(text(), |node, part| node.get(part))
        .unwrap_or_else(|| panic!("No text for \"{key}\" in data/text.json"))
}

/// The text for a key, with `{name}` placeholders filled from `vars`.
pub fn t(key: &str, vars: &[(&str, String)]) -> String {
    let mut s = find(key)
        .as_str()
        .unwrap_or_else(|| panic!("\"{key}\" in data/text.json is not a single text"))
        .to_string();
    for (name, value) in vars {
        s = s.replace(&format!("{{{name}}}"), value);
    }
    s
}

/// The `one` or `many` text under a key, picked by `n`, with `{n}` and the other placeholders filled.
pub fn n(key: &str, n: i64, vars: &[(&str, String)]) -> String {
    let form = if n == 1 { "one" } else { "many" };
    let mut all: Vec<(&str, String)> = vec![("n", n.to_string())];
    all.extend(vars.iter().cloned());
    t(&format!("{key}.{form}"), &all)
}

/// One item of a list of texts, such as the bond order words.
pub fn item(key: &str, i: usize) -> String {
    find(key).get(i).and_then(Value::as_str).unwrap_or_default().to_string()
}

/// "one connection point", "two connection points", "5 connection points".
pub fn counted(n: u32, word: &str) -> String {
    let numbers = find("numbers").as_array().map_or(0, Vec::len);
    let number = if n > 0 && (n as usize) < numbers {
        item("numbers", n as usize)
    } else {
        n.to_string()
    };
    format!("{number} {word}{}", if n == 1 { "" } else { "s" })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fills_placeholders_and_counts() {
        assert_eq!(
            t("molecule.full", &[("max", "12".into())]),
            "The workspace holds 12 atoms. Clear it or remove an atom first."
        );
        assert_eq!(counted(1, "connection point"), "one connection point");
        assert_eq!(counted(3, "connection point"), "three connection points");
        assert_eq!(counted(7, "bond"), "7 bonds");
        assert_eq!(item("molecule.orders", 2), "Double");
    }
}
