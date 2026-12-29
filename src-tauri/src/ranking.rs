// Ranking is a read-only projection of the saved archive, not of the current draft.
use crate::models::{fold, Criterion, Review, Weights};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Metric {
    Overall,
    Criterion(Criterion),
}
impl Metric {
    pub fn label(self) -> &'static str {
        match self { Self::Overall => "Genel puan", Self::Criterion(c) => c.label() }
    }
    pub fn value(self, r: &Review, w: &Weights) -> Option<f64> {
        match self {
            Self::Overall => { let p = w.choose(None,r,false).ok()?; r.score(w.get(&p).ok()?) }
            Self::Criterion(c) => r.ratings.get(&c).and_then(|v|v.score),
        }.filter(|v|v.is_finite())
    }
}

#[derive(Clone, Debug, Default)]
pub struct Filters {
    pub query: String,
    pub genre: String,
    pub year: Option<u16>,
    pub profile: String,
}
impl Filters {
    fn accepts(&self, r: &Review, w: &Weights) -> bool {
        r.matches(self.query.trim())
            && (self.genre.is_empty() || r.has_genre(&self.genre))
            && self.year.is_none_or(|y|r.year==y)
            && (self.profile.is_empty() || w.choose(None,r,false).is_ok_and(|p|p==self.profile))
    }
}
pub struct Ranked<'a> { pub review: &'a Review, pub score:f64, pub rank:usize }

pub fn rank<'a>(rows:&'a [Review], w:&Weights, metric:Metric, ascending:bool, filters:&Filters) -> (Vec<Ranked<'a>>,usize) {
    let mut missing=0;
    let mut scored=Vec::new();
    for r in rows.iter().filter(|r|filters.accepts(r,w)) {
        if let Some(value)=metric.value(r,w) {
            scored.push(Ranked{review:r,score:value,rank:0});
        }else{missing+=1;}
    }
    scored.sort_by(|a,b|{
        let order=if ascending {a.score.total_cmp(&b.score)} else {b.score.total_cmp(&a.score)};
        order.then_with(||fold(&a.review.title).cmp(&fold(&b.review.title)))
            .then_with(||a.review.year.cmp(&b.review.year))
            .then_with(||a.review.id.cmp(&b.review.id))
    });
    let mut previous=None;
    let mut place=0;
    for (index,entry) in scored.iter_mut().enumerate(){
        if previous!=Some(entry.score){place=index+1;previous=Some(entry.score);}
        entry.rank=place;
    }
    (scored,missing)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::Rating;
    fn film(name:&str,year:u16,value:Option<f64>)->Review {
        let mut r=Review::new(name.into(),year).unwrap();
        r.ratings.insert(Criterion::StoryAndPlot,Rating{score:value,note:Some("Sadece not da olabilir".into())});
        r
    }
    #[test] fn direction_missing_zero_and_ties(){
        let w=Weights::defaults();
        let rows=vec![film("B",2020,Some(9.0)),film("A",2020,Some(9.0)),
            film("Not",2020,None),film("Z",2020,Some(0.0)),film("C",2020,Some(5.0))];
        let metric=Metric::Criterion(Criterion::StoryAndPlot);
        let (high,missing)=rank(&rows,&w,metric,false,&Filters::default());
        assert_eq!(missing,1);
        assert_eq!(high.iter().map(|x|x.review.title.as_str()).collect::<Vec<_>>(),vec!["A","B","C","Z"]);
        assert_eq!(high.iter().map(|x|x.rank).collect::<Vec<_>>(),vec![1,1,3,4]);
        let (low,_)=rank(&rows,&w,metric,true,&Filters::default());
        assert_eq!(low.iter().map(|x|x.score).collect::<Vec<_>>(),vec![0.,5.,9.,9.]);
    }
    #[test] fn all_thirteen_use_raw_score_even_if_weight_zero(){
        let mut w=Weights::defaults();
        let mut r=film("A",2020,None);
        r.profile=Some("default".into());
        let map=w.profiles.get_mut("default").unwrap();
        for (i,c) in Criterion::ALL.into_iter().enumerate(){
            r.ratings.insert(c,Rating{score:Some(i as f64*0.5),note:None});
            map.insert(c,0.0);
        }
        for (i,c) in Criterion::ALL.into_iter().enumerate(){
            assert_eq!(Metric::Criterion(c).value(&r,&w),Some(i as f64*0.5));
        }
        assert_eq!(Metric::Overall.value(&r,&w),None);
    }
    #[test] fn filters_and_legacy_profile(){
        let w=Weights::defaults();
        let mut a=film("Örnek",2020,Some(8.));a.genres=vec!["Drama".into()];
        let mut b=film("Örnek 2",2021,Some(9.));b.genres=vec!["Drama".into()];b.profile=Some("sanat".into());
        let mut c=film("Örnek 3",2020,Some(10.));c.genres=vec!["Komedi".into()];
        let rows=[a,b,c];
        let f=Filters{query:"ÖRNEK".into(),genre:"drama".into(),year:Some(2020),profile:w.active_profile.clone()};
        let (r,missing)=rank(&rows,&w,Metric::Overall,false,&f);
        assert_eq!(missing,0);assert_eq!(r.len(),1);assert_eq!(r[0].review.title,"Örnek");
    }
    #[test] fn overall_uses_saved_profile_and_not_nil(){
        let mut w=Weights::defaults();
        w.profiles.get_mut("sanat").unwrap().insert(Criterion::StoryAndPlot,3.);
        w.profiles.get_mut("sanat").unwrap().insert(Criterion::Acting,1.);
        let mut r=film("A",2020,Some(10.));
        r.profile=Some("sanat".into());
        r.ratings.entry(Criterion::Acting).or_default().score=Some(2.);
        assert_eq!(Metric::Overall.value(&r,&w),Some(8.));
    }
}
