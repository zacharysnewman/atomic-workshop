//! The data files both apps read, so the app does not keep its own copies: elements, molecules, levels,
//! themes, sounds, feedback, all on-screen text and the tuning numbers.
use serde_json::{json, Value};

fn parse(name: &str, text: &str) -> Value {
    serde_json::from_str(text).unwrap_or_else(|e| panic!("data/{name} is not valid JSON: {e}"))
}

pub fn all() -> Value {
    json!({
        "elements": parse("elements.json", include_str!("../../data/elements.json")),
        "molecules": parse("molecules.json", include_str!("../../data/molecules.json")),
        "levels": parse("levels.json", include_str!("../../data/levels.json")),
        "themes": parse("themes.json", include_str!("../../data/themes.json")),
        "sounds": parse("sounds.json", include_str!("../../data/sounds.json")),
        "feedback": parse("feedback.json", include_str!("../../data/feedback.json")),
        "text": parse("text.json", include_str!("../../data/text.json")),
        "rules": parse("rules.json", include_str!("../../data/rules.json")),
    })
}
