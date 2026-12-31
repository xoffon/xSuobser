use crate::{i18n::{AppError, Locale}, models::*};
#[derive(Clone,Copy)]
pub enum Format { Md, Json, Csv }
fn esc(s:&str)->String {format!("\"{}\"",s.replace('"',"\"\""))}
pub fn markdown(r:&Review,w:&Weights,p:Option<&str>,hide:bool,locale:&Locale)->Res<String>{
    let name=w.choose(p,r,false)?; let map=w.get(&name)?;
    let hidden=hide && r.contains_spoilers;
    let text = |key| locale.text(key);
    let score = |value: Option<f64>| value.map_or_else(
        || text("score.na").to_owned(),
        |value| locale.decimal(format!("{value:.2}")),
    );
    let hidden_note = text("markdown.hidden");
    let mut out = format!(
        "# {} ({})\n\n- {}: {}\n- {}: {}\n- {}: {}\n- {}: {}\n- {}: {} / 10\n- {}: {}\n\n",
        r.title, r.year, text("markdown.id"), r.id, text("film.watchedDate"), locale.date(r.watched_date),
        text("markdown.genres"), r.genres.join(", "), text("profile.label"), name,
        text("score.label"), score(r.score(map)), text("markdown.spoiler"),
        text(if r.contains_spoilers { "markdown.yes" } else { "markdown.no" }),
    );
    out.push_str(&format!("## {}\n\n{}\n\n## {}\n\n", text("notes.summary"),
        if hidden { hidden_note } else { r.summary.as_deref().unwrap_or("—") },
        text("markdown.criteria")));
    for c in Criterion::ALL {
        let rating = r.ratings.get(&c);
        let label = format!("criterion.{}.label", c.code());
        let weight = locale.decimal(map.get(&c).unwrap_or(&1.0).to_string());
        let note = rating.and_then(|r| r.note.as_deref()).unwrap_or("—");
        out.push_str(&format!("### {} {} — {} (×{})\n\n{}\n\n", c.code(), locale.text(&label),
            score(rating.and_then(|r| r.score)), weight, if hidden { hidden_note } else { note }));
    }
    Ok(out)
}
pub fn render(rows:&[&Review],w:&Weights,p:Option<&str>,format:Format,hide:bool,locale:&Locale)->Res<String>{
    match format {
        Format::Md=>rows.iter().map(|r|markdown(r,w,p,hide,locale)).collect::<Res<Vec<_>>>().map(|v|v.join("\n---\n\n")),
        Format::Json=>{
            let mut result=Vec::new();
            for r in rows {
                let mut review=(**r).clone(); let name=w.choose(p,r,false)?;
                if hide && review.contains_spoilers {review.summary=None;for v in review.ratings.values_mut(){v.note=None;}}
                review.profile=Some(name);
                result.push(review);
            }
            serde_json::to_string_pretty(&result).map_err(|e|AppError::new("error.exportJson").with("detail", e))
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
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn escapes() {
        assert_eq!(esc("a,\"b\""), "\"a,\"\"b\"\"\"");
    }

    #[test]
    fn markdown_is_localized_and_data_exports_are_stable() {
        let mut review = Review::new("Kişisel film adı".into(), 2024).unwrap();
        review.watched_date = chrono::NaiveDate::from_ymd_opt(2024, 4, 15).unwrap();
        review.contains_spoilers = true;
        review.summary = Some("Kişisel film notu".into());
        review.ratings.get_mut(&Criterion::StoryAndPlot).unwrap().score = Some(8.5);
        let weights = Weights::defaults();
        let en = Locale::new(Some("en"));
        let tr = Locale::new(Some("tr"));
        let english = markdown(&review, &weights, None, true, &en).unwrap();
        let turkish = markdown(&review, &weights, None, false, &tr).unwrap();
        assert!(english.contains("Story and plot — 8.50") && english.contains("04/15/2024"));
        assert!(english.contains("[Spoiler hidden]") && !english.contains("Kişisel film notu"));
        assert!(turkish.contains("Hikâye ve kurgu — 8,50") && turkish.contains("15.04.2024"));
        assert!(turkish.contains("Kişisel film adı") && turkish.contains("Kişisel film notu"));
        for format in [Format::Json, Format::Csv] {
            assert_eq!(render(&[&review], &weights, None, format, false, &en).unwrap(),
                render(&[&review], &weights, None, format, false, &tr).unwrap());
        }
    }
}
