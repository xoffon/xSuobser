use crate::i18n::AppError;
use crate::models::*;
use fs2::FileExt;
use serde::{Serialize, de::DeserializeOwned};
use std::{fs::{self, File, OpenOptions}, io::Write, path::{Path, PathBuf}, collections::BTreeSet};
use uuid::Uuid;
pub struct Store { pub dir: PathBuf, _lock: File }
fn err(e: impl std::fmt::Display) -> AppError { AppError::new("error.io").with("detail", e) }
fn read<T: DeserializeOwned>(p:&Path)->Res<Option<T>> {
    match fs::read(p) {
        Ok(bytes)=>serde_json::from_slice(&bytes).map(Some).map_err(|e|AppError::new("error.archiveRead").with("path", p.display()).with("detail", e)),
        Err(e) if e.kind()==std::io::ErrorKind::NotFound=>Ok(None),
        Err(e)=>Err(err(e))
    }
}
pub fn write_new(p:&Path, bytes:&[u8])->Res<()> {
    let mut f=OpenOptions::new().write(true).create_new(true).open(p).map_err(err)?;
    f.write_all(bytes).map_err(err)?; f.sync_all().map_err(err)
}
fn atomic<T:Serialize+?Sized>(p:&Path, value:&T)->Res<()> {
    let data=serde_json::to_vec_pretty(value).map_err(err)?;
    let dir=p.parent().ok_or_else(|| AppError::new("error.parentMissing"))?;
    let name=p.file_name().ok_or_else(|| AppError::new("error.filenameMissing"))?.to_string_lossy();
    let tmp=dir.join(format!(".{name}.{}.tmp",Uuid::new_v4()));
    write_new(&tmp,&data)?;
    if p.exists() {
        let backup=dir.join(format!("{name}.{}.bak",Uuid::new_v4()));
        write_new(&backup,&fs::read(p).map_err(err)?)?;
    }
    fs::rename(&tmp,p).map_err(err)?;
    File::open(dir).and_then(|f|f.sync_all()).map_err(err)?;
    Ok(())
}
impl Store {
    pub fn open(dir:Option<PathBuf>)->Res<Self> {
        let dir=match dir {Some(p)=>p,None=>PathBuf::from(std::env::var_os("HOME").ok_or_else(|| AppError::new("error.homeMissing"))?).join("Library/Application Support/cine-rust")};
        fs::create_dir_all(&dir).map_err(err)?;
        let file=OpenOptions::new().read(true).write(true).create(true).truncate(false).open(dir.join(".lock")).map_err(err)?;
        FileExt::try_lock_exclusive(&file).map_err(|e|AppError::new("error.archiveLock").with("detail", e))?;
        Ok(Self{dir,_lock:file})
    }
    pub fn reviews(&self)->Res<Vec<Review>> {
        let r:Vec<Review>=read(&self.dir.join("reviews.json"))?.unwrap_or_default();
        let mut ids=BTreeSet::new();
        for x in &r { x.validate()?; if !ids.insert(&x.id) { return Err(AppError::new("error.duplicateId")); } }
        Ok(r)
    }
    pub fn weights(&self)->Res<Weights> {
        let mut w:Weights=read(&self.dir.join("weights.json"))?.unwrap_or_else(Weights::defaults);
        w.normalize()?; Ok(w)
    }
    pub fn save_reviews(&self,r:&[Review])->Res<()> { for x in r {x.validate()?;} atomic(&self.dir.join("reviews.json"),r) }
    pub fn save_weights(&self,w:&Weights)->Res<()> { atomic(&self.dir.join("weights.json"),w) }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn roundtrip_backup_and_bad_json() {
        let dir=std::env::temp_dir().join(format!("cine-test-{}",Uuid::new_v4()));
        let s=Store::open(Some(dir.clone())).unwrap();
        let r=Review::new("Örnek".into(),2016).unwrap();
        s.save_reviews(&[r.clone()]).unwrap(); s.save_reviews(&[r.clone()]).unwrap();
        assert_eq!(s.reviews().unwrap(),vec![r]);
        assert!(fs::read_dir(&dir).unwrap().any(|p|p.unwrap().path().extension().is_some_and(|e|e=="bak")));
        assert!(Store::open(Some(dir.clone())).is_err());
        fs::write(dir.join("reviews.json"),b"bad").unwrap();
        assert!(s.reviews().is_err());
        drop(s); fs::remove_dir_all(dir).unwrap();
    }
}
