use chrono::{Local, NaiveDate};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};
use uuid::Uuid;
pub type Res<T> = Result<T, String>;

macro_rules! criteria {
    ($($variant:ident => ($code:literal, $label:literal, $hint:literal)),+ $(,)?) => {
        #[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
        pub enum Criterion { $(#[serde(rename=$code)] $variant),+ }
        impl Criterion {
            pub const ALL: [Self; 13] = [$(Self::$variant),+];
            pub fn code(self) -> &'static str { match self { $(Self::$variant => $code),+ } }
            pub fn label(self) -> &'static str { match self { $(Self::$variant => $label),+ } }
            pub fn hint(self) -> &'static str { match self { $(Self::$variant => $hint),+ } }
            pub fn parse(code: &str) -> Res<Self> {
                Self::ALL.into_iter().find(|c| c.code() == code).ok_or_else(|| format!("Geçersiz kriter: {code}"))
            }
        }
    }
}
criteria! {
    StoryAndPlot => ("1.1", "Hikâye ve kurgu", "Neden-sonuç, iç tutarlılık, çatışma ve çözüm."),
    CharacterDevelopment => ("1.2", "Karakterler ve karakter gelişimi", "Motivasyon, derinlik ve değişimin inandırıcılığı."),
    Worldbuilding => ("1.3", "Dünya inşası", "Dünyanın kuralları, atmosferi ve tutarlılığı."),
    Direction => ("1.4", "Yönetmenlik", "Vizyon, sahne tercihleri ve bütünlük."),
    Cinematography => ("1.5", "Görüntü yönetimi", "Işık, renk, kompozisyon ve kamera hareketleri."),
    Acting => ("1.6", "Oyunculuk", "İnandırıcılık, nüans ve karakterler arası etkileşim."),
    DialogueAndSubtext => ("1.7", "Diyaloglar ve alt metin", "Doğallık, anlatım ve söylenmeyen anlamlar."),
    EditingAndPacing => ("1.8", "Kurgu montajı ve tempo", "Akış, ritim ve sahneler arası geçişler."),
    MusicAndSoundDesign => ("1.9", "Müzik ve ses tasarımı", "Sesin anlatı, atmosfer ve duyguya katkısı."),
    ProductionDesign => ("1.10", "Sanat ve prodüksiyon tasarımı", "Mekân, kostüm, dekor ve görsel dünya."),
    ThematicDepth => ("1.11", "Tematik, felsefi ve psikolojik derinlik", "Temaların işlenmesi, katmanlar ve düşünsel bütünlük."),
    Originality => ("1.12", "Özgünlük ve yaratıcılık", "Yaratıcı tercihler ve klişelerin kullanımı."),
    Impact => ("1.13", "Duygusal ve entelektüel etki", "İzleyicide bıraktığı kalıcı duygu ve düşünceler.")
}
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Rating { pub score: Option<f64>, pub note: Option<String> }
pub type WeightMap = BTreeMap<Criterion, f64>;
fn default_profile() -> String { "default".into() }
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Weights {
    #[serde(default="default_profile")] pub active_profile: String,
    #[serde(default)] pub profiles: BTreeMap<String, WeightMap>,
    #[serde(default, skip_serializing_if="BTreeMap::is_empty")] pub values: WeightMap,
}
impl Weights {
    pub fn defaults() -> Self {
        serde_json::from_str(include_str!("../weights.example.json")).expect("Bundled weights")
    }
    pub fn normalize(&mut self) -> Res<()> {
        let legacy = std::mem::take(&mut self.values);
        let m = self.profiles.entry(self.active_profile.clone()).or_default();
        for (k,v) in legacy { m.entry(k).or_insert(v); }
        for (name, map) in Self::defaults().profiles { self.profiles.entry(name).or_insert(map); }
        for map in self.profiles.values() { for &w in map.values() { validate_weight(w)?; } }
        Ok(())
    }
    pub fn get(&self, name: &str) -> Res<&WeightMap> {
        self.profiles.get(name).ok_or_else(|| format!("Profil bulunamadı: {name}"))
    }
    pub fn choose(&self, explicit: Option<&str>, r: &Review, auto: bool) -> Res<String> {
        let name = explicit.map(str::to_owned)
            .or_else(|| if auto { r.genres.iter().find_map(|g| {
                let p = match fold(g).as_str() {
                    "bilim kurgu"|"bilimkurgu"|"sci-fi"|"science fiction" => "bilimkurgu",
                    "sanat"|"drama"|"arthouse" => "sanat",
                    "aksiyon"|"macera"|"gişe"|"gise"|"action" => "gise",
                    _ => return None,
                }; Some(p.to_string())
            }) } else { None })
            .or_else(|| r.profile.clone()).unwrap_or_else(|| self.active_profile.clone());
        self.get(&name)?;
        Ok(name)
    }
}
pub fn validate_weight(w: f64) -> Res<()> {
    if w.is_finite() && (0.0..=1_000_000.0).contains(&w) { Ok(()) }
    else { Err("Ağırlık 0–1000000 arasında sonlu olmalı.".into()) }
}
pub fn parse_score(s: &str) -> Res<Option<f64>> {
    let s = s.trim();
    if matches!(s.to_ascii_lowercase().as_str(), "" | "-" | "na" | "n/a") { return Ok(None); }
    let n: f64 = s.replace(',', ".").parse().map_err(|_| "0–10 arası puan veya N/A girin.".to_string())?;
    if (0.0..=10.0).contains(&n) && (n*2.0).fract()==0.0 { Ok(Some(n)) }
    else { Err("Puan 0–10 arası, 0.5 adımlı olmalı.".into()) }
}
pub fn fold(s: &str) -> String { s.to_lowercase().replace('ı', "i").replace('\u{307}', "") }
pub fn genres(s: &str) -> Vec<String> {
    let mut seen = BTreeSet::new();
    s.split(',').map(str::trim).filter(|x| !x.is_empty() && seen.insert(fold(x))).map(str::to_owned).collect()
}
pub fn slug(title: &str, year: u16) -> String {
    let x: String = fold(title).chars().map(|c| if c.is_alphanumeric() { c } else { '-' }).collect();
    format!("{}-{year}", x.split('-').filter(|s| !s.is_empty()).collect::<Vec<_>>().join("-"))
}
pub fn date(s: &str) -> Res<NaiveDate> { NaiveDate::parse_from_str(s, "%Y-%m-%d").map_err(|_| "Tarih YYYY-MM-DD biçiminde olmalı.".into()) }
pub fn optional(s: String) -> Option<String> { if s.trim().is_empty() { None } else { Some(s) } }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Review {
    pub id: String, pub slug: String, pub title: String, pub year: u16,
    pub watched_date: NaiveDate,
    #[serde(default)] pub genres: Vec<String>,
    #[serde(default)] pub contains_spoilers: bool,
    #[serde(default)] pub ratings: BTreeMap<Criterion, Rating>,
    #[serde(default)] pub summary: Option<String>,
    #[serde(default)] pub profile: Option<String>,
}
impl Review {
    pub fn new(title: String, year: u16) -> Res<Self> {
        if title.trim().is_empty() || !(1880..=2200).contains(&year) { return Err("Film adı ve geçerli yapım yılı (1880–2200) gerekli.".into()); }
        Ok(Self { id: Uuid::new_v4().to_string(), slug: slug(&title,year), title, year, watched_date: Local::now().date_naive(), genres: vec![], contains_spoilers: false,
            ratings: Criterion::ALL.into_iter().map(|c|(c,Rating::default())).collect(), summary: None, profile: None })
    }
    pub fn validate(&self) -> Res<()> {
        if self.id.is_empty() || self.title.trim().is_empty() || !(1880..=2200).contains(&self.year) { return Err("Geçersiz film kaydı.".into()); }
        for r in self.ratings.values() { if let Some(n)=r.score { if !n.is_finite() || !(0.0..=10.0).contains(&n) { return Err("Arşivde geçersiz puan.".into()); } } }
        Ok(())
    }
    pub fn score(&self, w: &WeightMap) -> Option<f64> {
        let (mut sum, mut total) = (0.0, 0.0);
        for c in Criterion::ALL {
            if let Some(s) = self.ratings.get(&c).and_then(|r| r.score) {
                let weight = *w.get(&c).unwrap_or(&1.0);
                if weight > 0.0 { sum += s*weight; total += weight; }
            }
        }
        if total>0.0 { Some(sum/total) } else { None }
    }
    pub fn has_genre(&self,g:&str)->bool { self.genres.iter().any(|s| fold(s)==fold(g.trim())) }
    pub fn matches(&self,q:&str)->bool {
        let q=fold(q); fold(&self.title).contains(&q) || self.genres.iter().any(|g|fold(g).contains(&q)) ||
        self.summary.as_ref().is_some_and(|x|fold(x).contains(&q)) ||
        self.ratings.values().any(|r|r.note.as_ref().is_some_and(|x|fold(x).contains(&q)))
    }
}
pub fn score_text(s: Option<f64>) -> String { s.map(|x|format!("{x:.2}")).unwrap_or_else(||"N/A".into()) }
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn weighted_na_zero() {
        let mut r=Review::new("Test".into(),2020).unwrap();
        let a=Criterion::ALL[0]; let b=Criterion::ALL[1]; let c=Criterion::ALL[2];
        r.ratings.get_mut(&a).unwrap().score=Some(9.0);
        r.ratings.get_mut(&b).unwrap().score=Some(3.0);
        let w=WeightMap::from([(a,2.0),(b,1.0),(c,9.0)]);
        assert_eq!(r.score(&w),Some(7.0));
        assert_eq!(r.score(&WeightMap::from([(a,0.0),(b,0.0)])),None);
    }
    #[test] fn validation() {
        assert_eq!(parse_score("8,5").unwrap(),Some(8.5));
        assert!(parse_score("8.3").is_err()); assert!(parse_score("NaN").is_err());
        assert_eq!(parse_score("N/A").unwrap(),None);
        assert_eq!(genres("Drama, drama, BİLİM KURGU, bilim kurgu").len(),2);
        assert!(date("2026-02-30").is_err());
    }
    #[test] fn ids_and_json() {
        let a=Review::new("A".into(),2020).unwrap(); let b=Review::new("A".into(),2020).unwrap();
        assert_ne!(a.id,b.id);
        let s=serde_json::to_string(&a).unwrap(); assert!(s.contains("\"1.13\""));
        assert_eq!(serde_json::from_str::<Review>(&s).unwrap(),a);
    }
    #[test] fn defaults_and_auto() {
        let w=Weights::defaults(); let mut r=Review::new("A".into(),2020).unwrap(); r.genres=genres("Bilim Kurgu");
        assert_eq!(w.choose(None,&r,true).unwrap(),"bilimkurgu"); assert!(w.choose(Some("bad"),&r,true).is_err());
    }
}
