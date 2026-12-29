#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod models;
mod storage;
mod export;
mod ranking;
use models::*;
use storage::Store;
use std::{path::PathBuf, sync::Mutex};
use serde::Serialize;
use tauri::State;

#[derive(Serialize)]
struct CriterionInfo { code:&'static str,label:&'static str,hint:&'static str }
#[derive(Serialize)]
struct Snapshot { reviews:Vec<Review>,weights:Weights,criteria:Vec<CriterionInfo>,directory:String }
struct Archive { store:Store,rows:Vec<Review>,weights:Weights }
impl Archive {
    fn open(dir:Option<PathBuf>)->Res<Self>{
        let store=Store::open(dir)?;
        let rows=store.reviews()?;let weights=store.weights()?;
        Ok(Self{store,rows,weights})
    }
    fn snapshot(&self)->Snapshot {
        Snapshot{reviews:self.rows.clone(),weights:self.weights.clone(),
            criteria:Criterion::ALL.into_iter().map(|c|CriterionInfo{code:c.code(),label:c.label(),hint:c.hint()}).collect(),
            directory:self.store.dir.display().to_string()}
    }
    fn validated(&self,mut review:Review)->Res<Review>{
        review.title=review.title.trim().to_owned();
        review.slug=slug(&review.title,review.year);
        review.genres=genres(&review.genres.join(","));
        review.profile=Some(self.weights.choose(None,&review,false)?);
        review.validate()?;
        // Preserve any score loaded from a previous release, including non-half values.
        // The editor only creates half-point scores.
        Ok(review)
    }
    fn save(&mut self,review:Review)->Res<Review>{
        let review=self.validated(review)?;
        let mut next=self.rows.clone();
        if let Some(r)=next.iter_mut().find(|r|r.id==review.id){*r=review.clone();}else{next.push(review.clone());}
        self.store.save_reviews(&next)?;
        self.rows=next;
        Ok(review)
    }
    fn remove(&mut self,id:&str)->Res<()>{
        if !self.rows.iter().any(|r|r.id==id){return Err("Kayıt bulunamadı.".into())}
        let next=self.rows.iter().filter(|r|r.id!=id).cloned().collect::<Vec<_>>();
        self.store.save_reviews(&next)?;
        self.rows=next;Ok(())
    }
    fn set_weights(&mut self,mut weights:Weights)->Res<Weights>{
        weights.normalize()?;
        for r in &self.rows{weights.choose(None,r,false)?;}
        self.store.save_weights(&weights)?;
        self.weights=weights.clone();Ok(weights)
    }
}
#[derive(Default)]
struct AppState(Mutex<Option<Archive>>);
fn with_archive<T>(state:&State<'_,AppState>,f:impl FnOnce(&mut Archive)->Res<T>)->Res<T>{
    let mut guard=state.inner().0.lock().map_err(|_|"Arşiv durumu kilitlenemedi.".to_string())?;
    let archive=guard.as_mut().ok_or("Arşiv açık değil. Yeniden dene.")?;
    f(archive)
}
#[tauri::command]
fn open_archive(state:State<'_,AppState>)->Res<Snapshot>{
    let mut guard=state.inner().0.lock().map_err(|_|"Arşiv durumu kilitlenemedi.".to_string())?;
    if guard.is_none(){
        let dir=std::env::var_os("CINE_RUST_DATA_DIR").map(PathBuf::from);
        *guard=Some(Archive::open(dir)?);
    }
    Ok(guard.as_ref().ok_or("Arşiv açılamadı.")?.snapshot())
}
#[tauri::command]
fn new_review(state:State<'_,AppState>)->Res<Review>{
    with_archive(&state,|a|{
        let year=chrono::Datelike::year(&chrono::Local::now().date_naive()) as u16;
        let mut r=Review::new("Yeni film".into(),year)?;
        r.title.clear();r.slug.clear();r.profile=Some(a.weights.active_profile.clone());
        Ok(r)
    })
}
#[tauri::command]
fn save_review(state:State<'_,AppState>,review:Review)->Res<Review>{with_archive(&state,|a|a.save(review))}
#[tauri::command]
fn remove_review(state:State<'_,AppState>,id:String)->Res<()> {with_archive(&state,|a|a.remove(&id))}
#[tauri::command]
fn save_weights(state:State<'_,AppState>,weights:Weights)->Res<Weights>{with_archive(&state,|a|a.set_weights(weights))}
#[tauri::command]
fn suggest_profile(state:State<'_,AppState>,review:Review)->Res<String>{
    with_archive(&state,|a|{let mut review=review;review.profile=None;a.weights.choose(None,&review,true)})
}
#[derive(serde::Deserialize)]
#[serde(rename_all="lowercase")]
enum ExportType { Md, Json, Csv }
impl ExportType {
    fn format(&self)->export::Format{match self{Self::Md=>export::Format::Md,Self::Json=>export::Format::Json,Self::Csv=>export::Format::Csv}}
}
#[tauri::command]
fn export_preview(state:State<'_,AppState>,review:Option<Review>,all:bool,format:ExportType,hide:bool)->Res<String>{
    with_archive(&state,|a|{
        if all {export::render(&a.rows.iter().collect::<Vec<_>>(),&a.weights,None,format.format(),hide)}
        else{let r=a.validated(review.ok_or("Film seçilmedi.")?)?;export::render(&[&r],&a.weights,None,format.format(),hide)}
    })
}
#[tauri::command]
async fn export_save(content:String,format:ExportType)->Res<Option<String>>{
    let ext=match format{ExportType::Md=>"md",ExportType::Json=>"json",ExportType::Csv=>"csv"};
    tauri::async_runtime::spawn_blocking(move|| -> Res<Option<String>> {
        match rfd::FileDialog::new().set_file_name(format!("xSuobser.{ext}")).add_filter(ext,&[ext]).save_file(){
            Some(path)=>{storage::write_new(&path,content.as_bytes()).map_err(|e|format!("Dosya yazılamadı; mevcut dosya üzerine yazılmaz: {e}"))?;Ok(Some(path.display().to_string()))}
            None=>Ok(None)
        }
    }).await.map_err(|e|e.to_string())?
}
#[tauri::command]
fn open_archive_folder(state:State<'_,AppState>)->Res<()>{
    with_archive(&state,|a|{
        #[cfg(target_os="macos")] let program="open";
        #[cfg(target_os="windows")] let program="explorer";
        #[cfg(target_os="linux")] let program="xdg-open";
        std::process::Command::new(program).arg(&a.store.dir).spawn().map(|_|()).map_err(|e|e.to_string())
    })
}
// The ranking module from v0.5 is also exposed for the real desktop view.
#[derive(Serialize)]
struct RankRow { id:String,score:f64,rank:usize }
#[derive(Serialize)]
struct Ranking { rows:Vec<RankRow>,missing:usize }
#[tauri::command]
fn get_ranking(state:State<'_,AppState>,metric:String,ascending:bool,query:String,genre:String,year:Option<u16>,profile:String)->Res<Ranking>{
    with_archive(&state,|a|{
        let m=if metric=="overall"{ranking::Metric::Overall}else{ranking::Metric::Criterion(Criterion::parse(&metric)?)};
        let filters=ranking::Filters{query,genre,year,profile};
        let (rows,missing)=ranking::rank(&a.rows,&a.weights,m,ascending,&filters);
        Ok(Ranking{rows:rows.into_iter().map(|r|RankRow{id:r.review.id.clone(),score:r.score,rank:r.rank}).collect(),missing})
    })
}
fn main(){
    tauri::Builder::default().manage(AppState::default())
        .invoke_handler(tauri::generate_handler![open_archive,new_review,save_review,remove_review,save_weights,suggest_profile,export_preview,export_save,open_archive_folder,get_ranking])
        .run(tauri::generate_context!()).expect("xSuobser başlatılamadı");
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn archive_roundtrip_preserves_uuid_note_only_and_lock(){
        let dir=std::env::temp_dir().join(format!("xsuobser-v1-{}",uuid::Uuid::new_v4()));
        let mut a=Archive::open(Some(dir.clone())).unwrap();
        let mut r=Review::new("Film".into(),2024).unwrap();
        let id=r.id.clone();
        r.ratings.entry(Criterion::Acting).or_default().note=Some("Yalnızca not".into());
        let saved=a.save(r).unwrap();
        assert_eq!(saved.id,id);assert_eq!(saved.ratings[&Criterion::Acting].score,None);
        assert!(Archive::open(Some(dir.clone())).is_err());
        drop(a);
        let a=Archive::open(Some(dir.clone())).unwrap();
        assert_eq!(a.rows[0],saved);
        drop(a);std::fs::remove_dir_all(dir).unwrap();
    }
    #[test] fn failed_validation_does_not_write(){
        let dir=std::env::temp_dir().join(format!("xsuobser-v1-{}",uuid::Uuid::new_v4()));
        let mut a=Archive::open(Some(dir.clone())).unwrap();
        let mut r=Review::new("Film".into(),2024).unwrap();r.title.clear();
        assert!(a.save(r).is_err());assert!(!dir.join("reviews.json").exists());
        drop(a);std::fs::remove_dir_all(dir).unwrap();
    }
}
