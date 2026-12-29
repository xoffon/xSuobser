use crate::models::*;
#[derive(Clone,Copy)]
pub enum Format { Md, Json, Csv }
fn esc(s:&str)->String {format!("\"{}\"",s.replace('"',"\"\""))}
pub fn markdown(r:&Review,w:&Weights,p:Option<&str>,hide:bool)->Res<String>{
    let name=w.choose(p,r,false)?; let map=w.get(&name)?;
    let hidden=hide && r.contains_spoilers;
    let mut out=format!("# {} ({})\n\n- ID: {}\n- İzleme tarihi: {}\n- Türler: {}\n- Profil: {}\n- Puan: {} / 10\n- Spoiler: {}\n\n",r.title,r.year,r.id,r.watched_date,r.genres.join(", "),name,score_text(r.score(map)),if r.contains_spoilers{"Evet"}else{"Hayır"});
    out.push_str(&format!("## Genel değerlendirme\n\n{}\n\n## Kriterler\n\n",if hidden{"[Spoiler gizlendi]"}else{r.summary.as_deref().unwrap_or("—")}));
    for c in Criterion::ALL { let rating=r.ratings.get(&c); out.push_str(&format!("### {} {} — {} (×{})\n\n{}\n\n",c.code(),c.label(),score_text(rating.and_then(|x|x.score)),map.get(&c).unwrap_or(&1.0),if hidden{"[Spoiler gizlendi]"}else{rating.and_then(|x|x.note.as_deref()).unwrap_or("—")})); }
    Ok(out)
}
pub fn render(rows:&[&Review],w:&Weights,p:Option<&str>,format:Format,hide:bool)->Res<String>{
    match format {
        Format::Md=>rows.iter().map(|r|markdown(r,w,p,hide)).collect::<Res<Vec<_>>>().map(|v|v.join("\n---\n\n")),
        Format::Json=>{
            let mut result=Vec::new();
            for r in rows {
                let mut review=(**r).clone(); let name=w.choose(p,r,false)?;
                if hide && review.contains_spoilers {review.summary=None;for v in review.ratings.values_mut(){v.note=None;}}
                review.profile=Some(name);
                result.push(review);
            }
            serde_json::to_string_pretty(&result).map_err(|e|e.to_string())
        }
        Format::Csv=>{
            let mut header=vec!["id".into(),"slug".into(),"title".into(),"year".into(),"genres".into(),"watched_date".into(),"profile".into(),"weighted_score".into(),"spoilers".into(),"summary".into()];
            for c in Criterion::ALL {header.push(format!("{}_score",c.code()));header.push(format!("{}_note",c.code()));}
            let mut out=header.join(",")+"\n";
            for r in rows {
                let name=w.choose(p,r,false)?;let hidden=hide&&r.contains_spoilers;
                let mut fields=vec![r.id.clone(),r.slug.clone(),r.title.clone(),r.year.to_string(),r.genres.join("; "),r.watched_date.to_string(),name.clone(),score_text(r.score(w.get(&name)?)),r.contains_spoilers.to_string(),if hidden{String::new()}else{r.summary.clone().unwrap_or_default()}];
                for c in Criterion::ALL {let v=r.ratings.get(&c);fields.push(score_text(v.and_then(|x|x.score)));fields.push(if hidden{String::new()}else{v.and_then(|x|x.note.clone()).unwrap_or_default()});}
                out.push_str(&fields.iter().map(|x|esc(x)).collect::<Vec<_>>().join(","));out.push('\n');
            }
            Ok(out)
        }
    }
}
#[cfg(test)] mod tests {use super::*;#[test]fn escapes(){assert_eq!(esc("a,\"b\""),"\"a,\"\"b\"\"\"");}}
