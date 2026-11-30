import { normalizeBackingTrackKeyRoot } from "./keys.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import styles from "../../data/backing-tracks/backing-track-styles.json" with { type: "json" };
import { catalogueHref, filterOptions, readFilters, queryTracks, filterQuery } from "./library.ts";
import { formatTrackTempo } from "./formatTempo.ts";
import { getStyleCollections, getStyleCollectionForTrack } from "./styleCollections.ts";
import { BACKING_TRACK_TEMPO_RANGES, matchesTempoRange, styleLabel, validateStyles } from "./filterConfig.ts";
const tracks = Array.from({length:30}, (_, i) => ({id:String(i),style:i%2 ? "rock":"blues",key:i%3 ? "C#":"Db",bpm:80+i}));
test("les collections et les liens des fiches suivent les mêmes sous-styles que les filtres", () => {
  const catalogue = [
    { id: "swing-a", style: "Swing manouche" },
    { id: "swing-b", style: "Swing manouche" },
    { id: "valse", style: "Valse manouche" },
    { id: "reggae", style: "Reggae roots" },
  ];
  const collections = getStyleCollections(catalogue);
  assert.deepEqual(collections.map(collection => collection.id), ["jazz-manouche"]);
  const [manouche] = collections;
  assert.deepEqual(manouche.tracks, queryTracks(catalogue, { genre: manouche.id, page: 1 }).items);
  for (const track of manouche.tracks) {
    assert.equal(getStyleCollectionForTrack(track)?.href, manouche.href);
  }
  assert.equal(getStyleCollectionForTrack(catalogue[3]), undefined);
  assert.deepEqual(getStyleCollections([]), []);
});
test("le tempo affiché est arrondi au dixième avec une virgule française", () => {
  assert.equal(formatTrackTempo(127.37), "127,4 BPM");
  assert.equal(formatTrackTempo(57.62), "57,6 BPM");
  assert.equal(formatTrackTempo(84.99), "85 BPM");
  assert.equal(formatTrackTempo(52), "52 BPM");
});
test("un sous-style reste affiché sur sa fiche et rejoint son genre dans le filtre", () => {
  const styles = ["Rock progressif", "Ballade rock", "Latin rock", "Hard rock des années 70"];
  const selection = styles.map((style, id) => ({ id: String(id), style, key: "D", bpm: 104 }));
  assert.deepEqual(queryTracks(selection, { genre: "rock", page: 1 }).items.map(track => styleLabel(track.style)), styles.slice(0, 3));
  assert.deepEqual(queryTracks(selection, { genre: "hard-rock", page: 1 }).items.map(track => track.id), ["3"]);
});
test("sans filtres : ordre et pagination stables",()=>{
 const f=readFilters(new URLSearchParams(),tracks), r=queryTracks(tracks,f);
 assert.equal(r.total,30);assert.equal(r.items.length,12);assert.equal(r.pages,3);assert.equal(r.items[0].id,"0");assert.equal(filterQuery(f),"");
 assert.equal(queryTracks(tracks,{...f,page:2}).items[0].id,"12");
});

test("la pagination publiée utilise des liens statiques et conserve les filtres et les pages locales en URL", () => {
  assert.equal(catalogueHref({ page: 1 }, 5), "/backing-tracks/");
  assert.equal(catalogueHref(readFilters(new URLSearchParams("page=3")), 5), "/backing-tracks/page/3/");
  assert.equal(catalogueHref({ genre: "blues", key: "F#", page: 2 }, 5), "/backing-tracks/?genre=blues&key=F%23&page=2");
  assert.equal(catalogueHref({ page: 6 }, 5), "/backing-tracks/?page=6");
});

test("une page de style démarre sur son genre et accepte les filtres de l’URL", () => {
  const initial = readFilters(new URLSearchParams(), { genre: "blues", page: 1 });
  assert.equal(initial.genre, "blues");
  assert.equal(queryTracks(tracks, initial).total, 15);

  const refined = readFilters(new URLSearchParams("key=C%23&tempo=90-120&page=2"), { genre: "blues" });
  assert.deepEqual(refined, { genre: "blues", key: "C#", tempoRange: "90-120", page: 2 });
  assert.equal(readFilters(new URLSearchParams("genre=inconnu"), { genre: "blues" }).genre, "blues");
  assert.equal(readFilters(new URLSearchParams("genre=rock"), { genre: "blues" }).genre, "rock");
  assert.equal(readFilters(new URLSearchParams(), { page: 3 }).page, 3);
});

test("le lien historique et le lien de collection rétablissent les mêmes filtres", () => {
  const collections = getStyleCollections(tracks);
  const fromQuery = readFilters(new URLSearchParams("genre=blues&key=C%23&tempo=90-120&page=2"));
  const href = catalogueHref(fromQuery, 3, collections);
  const url = new URL(href, "https://fretlab.fr");
  assert.equal(url.pathname, "/backing-tracks/styles/blues/");
  assert.equal(url.searchParams.has("genre"), false);
  assert.deepEqual(readFilters(url.searchParams, { genre: "blues" }), fromQuery);
  assert.equal(catalogueHref({ genre: "blues", page: 1 }, 3, collections), "/backing-tracks/styles/blues/");
});

test("changer de style conserve les autres critères et tous les morceaux rouvre le catalogue", () => {
  const collections = getStyleCollections(tracks);
  const filters = { genre: "blues", key: "G", tempoRange: "90-120", page: 2 };
  assert.equal(catalogueHref({ ...filters, genre: "rock", page: 1 }, 3, collections),
    "/backing-tracks/styles/rock/?key=G&tempo=90-120");
  assert.equal(catalogueHref({ ...filters, genre: "funk", page: 1 }, 3, collections),
    "/backing-tracks/?genre=funk&key=G&tempo=90-120");
  assert.equal(catalogueHref({ page: 1 }, 3, collections), "/backing-tracks/");
});

test("styles exclusivement issus du JSON, même catalogue vide ou style inconnu",()=>{
 assert.deepEqual(filterOptions(tracks).styles,styles);
 assert.deepEqual(filterOptions([]).styles,styles);
 assert.deepEqual(filterOptions([{style:"Jazz",key:"G"}]).styles,styles);
 assert.throws(()=>validateStyles([...styles,styles[0]]));
 assert.equal(filterOptions().keys.length,12);
 assert.equal(readFilters(new URLSearchParams("genre=funk"),[]).genre,"funk");
 assert.equal(queryTracks(tracks,{genre:"funk",page:1}).total,0);
});
test("style + tonalité + tempo AND avant pagination",()=>{
 const f=readFilters(new URLSearchParams("genre=blues&key=C%23&tempo=90-120"),tracks);
 assert.deepEqual(queryTracks(tracks,f).items.map(t=>t.id),["10","12","14","16","18","20","22","24","26","28"]);
 assert.equal(queryTracks(tracks,{...f,key:"C#"}).items.every(t=>["C#","Db"].includes(t.key)),true);
 assert.equal(queryTracks([{style:"Blues",bpm:100,key:"Db"}],f).total,1);
});
for(const [bpm,id] of [[59,"under-60"],[60,"60-90"],[89,"60-90"],[90,"90-120"],[119,"90-120"],[120,"120-180"],[179,"120-180"],[180,"180-220"],[220,"180-220"],[221,"over-220"],[89.99,"60-90"],[220.01,"over-220"]]) {
 test(`${bpm} BPM appartient uniquement à ${id}`,()=>{assert.deepEqual(BACKING_TRACK_TEMPO_RANGES.filter(r=>matchesTempoRange(bpm,r.id)).map(r=>r.id),[id]);assert.equal(matchesTempoRange(bpm),true);});
}
test("paramètres valides, invalides et anciennes bornes ignorées",()=>{
 const f=readFilters(new URLSearchParams("genre=Jazz&key=invalid&tempo=invalid&page=Infinity&tempoMin=90&tempoMax=120"),tracks);
 assert.equal(filterQuery(f),"");
 assert.equal(readFilters(new URLSearchParams("tempo=90-120"),tracks).tempoRange,"90-120");
 assert.equal(readFilters(new URLSearchParams("page=1.5"),tracks).page,1);
 assert.equal(queryTracks(tracks,{page:999}).page,3);
});
test("zéro résultat, reset, aller-retour URL et retour page 1 lors de l’application",()=>{
 const f=readFilters(new URLSearchParams("key=Db&tempo=over-220&page=2"),tracks);
 assert.equal(queryTracks(tracks,f).total,0);assert.equal(queryTracks(tracks,f).page,1);
 assert.equal(filterQuery({page:1}),"");
 const valid=readFilters(new URLSearchParams("genre=rock&tempo=90-120&page=2"),tracks);
 assert.deepEqual(readFilters(new URLSearchParams(filterQuery(valid)),tracks),valid);
 assert.equal(filterQuery({...valid,page:1}).includes("page="),false);
 assert.equal(queryTracks([],{page:99}).page,1);
});

test("tonalités prédéfinies dans l’ordre, indépendantes du catalogue",()=>{
 const expected=["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];
 assert.deepEqual(filterOptions().keys.map(k=>k.id),expected);
 assert.deepEqual(filterOptions().keys.map(k=>k.label),expected);
 assert.equal(readFilters(new URLSearchParams("key=F%23")).key,"F#");
});
for(const [input,root] of [["A","A"],["Am","A"],["A minor","A"],["C#m","C#"],["C# minor","C#"],["G# minor","G#"],["Bb","A#"],["Bbm","A#"],["Eb minor","D#"],["Ebm","D#"],["Db","C#"],["Gb","F#"],["Ab","G#"]]) {
 test(`fondamentale ${input} → ${root}, sans modifier la donnée`,()=>{
  const track={key:input,bpm:100};
  assert.equal(normalizeBackingTrackKeyRoot(input),root);
  assert.equal(queryTracks([track],{key:root,page:1}).total,1);
  assert.equal(track.key,input);
 });
}
test("valeurs de tonalité invalides et URL dièse encodée / reset",()=>{
 for(const key of ["","H","Am7","Apple","C##","unknown"]) assert.equal(normalizeBackingTrackKeyRoot(key),undefined);
 for(const key of ["Db","Am","F♯","invalid"]) assert.equal(readFilters(new URLSearchParams({key})).key,undefined);
 const query=filterQuery({key:"F#",page:1});assert.equal(query,"key=F%23");
 const url=new URL('/backing-tracks?'+query,'https://fretlab.fr');assert.equal(url.hash,"");assert.equal(readFilters(url.searchParams).key,"F#");
 assert.equal(new URLSearchParams(filterQuery({page:1})).has("key"),false);
});
