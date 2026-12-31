use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, sync::OnceLock};

#[derive(Debug, Serialize)]
pub struct AppError {
    pub key: &'static str,
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    args: BTreeMap<&'static str, String>,
}

impl AppError {
    pub fn new(key: &'static str) -> Self {
        Self { key, args: BTreeMap::new() }
    }

    pub fn with(mut self, name: &'static str, value: impl std::fmt::Display) -> Self {
        self.args.insert(name, value.to_string());
        self
    }

    pub fn with_context(mut self, key: &'static str) -> Self {
        self.key = key;
        self
    }
}

#[derive(Deserialize)]
struct Catalogs {
    default: String,
    languages: Vec<Language>,
    messages: BTreeMap<String, BTreeMap<String, String>>,
}

#[derive(Deserialize)]
struct Language {
    code: String,
    date: String,
    decimal: String,
}

fn catalogs() -> &'static Catalogs {
    static CATALOGS: OnceLock<Catalogs> = OnceLock::new();
    CATALOGS.get_or_init(|| {
        let data = include_str!("../../frontend/locales/catalogs.js");
        let json = data.trim_end().strip_prefix("const XSUOBSER_LOCALES = ")
            .and_then(|s| s.strip_suffix(';')).expect("Generated locale bundle");
        serde_json::from_str(json).expect("Valid locale catalogs")
    })
}

pub struct Locale(&'static Language);

impl Locale {
    pub fn new(code: Option<&str>) -> Self {
        let catalogs = catalogs();
        Self(catalogs.languages.iter().find(|language| Some(language.code.as_str()) == code)
            .or_else(|| catalogs.languages.iter().find(|language| language.code == catalogs.default))
            .expect("Default locale"))
    }

    pub fn text<'a>(&self, key: &'a str) -> &'a str {
        let catalogs = catalogs();
        catalogs.messages.get(&self.0.code).and_then(|m| m.get(key))
            .filter(|text| !text.is_empty())
            .or_else(|| catalogs.messages.get(&catalogs.default).and_then(|m| m.get(key)))
            .map_or(key, String::as_str)
    }

    pub fn date(&self, date: chrono::NaiveDate) -> String {
        date.format(&self.0.date).to_string()
    }

    pub fn decimal(&self, number: String) -> String {
        number.replace('.', &self.0.decimal)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_local_data_and_falls_back_to_english() {
        let date = chrono::NaiveDate::from_ymd_opt(2024, 4, 15).unwrap();
        assert_eq!(Locale::new(Some("unsupported")).text("nav.archive"), "Archive");
        let tr = Locale::new(Some("tr"));
        assert_eq!(tr.text("nav.archive"), "Arşiv");
        assert_eq!(tr.date(date), "15.04.2024");
        assert_eq!(tr.decimal("8.50".into()), "8,50");
    }
}
