import type { BackingTrackSummary } from "../../domain/music/backingTracks.ts";
import { styleId, styleLabel } from "./filterConfig.ts";

// Each entry has its own musical selection note. Other genres remain available as filters.
const collections = [
  {
    id: "blues",
    title: "Backing tracks blues pour guitare",
    description: "Le shuffle en sol invite au jeu ternaire. Le Chicago blues en ré laisse des silences pour répondre au groupe, et le slow blues en do donne de la place aux notes tenues.",
  },
  {
    id: "rock",
    title: "Backing tracks rock pour guitare",
    description: "Du slowcore au rockabilly, la place laissée aux phrases de guitare change avec le tempo. Le rock progressif en 6/8 offre aussi une pulsation en deux temps.",
  },
  {
    id: "jazz-manouche",
    title: "Backing tracks jazz manouche pour guitare",
    description: "Manouche Swing Express 1 et 2 permettent de jouer en la mineur à deux tempos. La valse en ré mineur et le boléro en do majeur offrent deux autres façons de phraser.",
  },
  {
    id: "musiques-latines",
    title: "Backing tracks de musiques latines pour guitare",
    description: "Le son cubain et la cumbia invitent à jouer avec les contretemps. Le boléro, le tango et le festejo permettent de comparer trois rythmes en ré mineur.",
  },
  {
    id: "soul",
    title: "Backing tracks soul pour guitare",
    description: "En fa majeur, le balancement du 6/8 de Memphis et le tempo rapide de la northern soul donnent deux caractères à la même tonalité. Le gospel et la néo-soul complètent la sélection.",
  },
  {
    id: "country",
    title: "Backing tracks country pour guitare",
    description: "La valse de Nashville accompagne les phrases en trois temps. Le western en mi mineur et le chicken picking rapide en mi majeur explorent deux autres facettes de la country.",
  },
  {
    id: "pop",
    title: "Backing tracks pop pour guitare",
    description: "La ballade en la mineur se prête aux mélodies espacées. En sol majeur, la jangle pop et la power pop permettent de travailler la même tonalité à des tempos plus vifs.",
  },
].map(collection => ({
  ...collection,
  label: styleLabel(collection.id),
  href: `/backing-tracks/styles/${collection.id}/`,
}));

export function getStyleCollectionForTrack(track: Pick<BackingTrackSummary, "style">) {
  const id = styleId(track.style);
  return collections.find(collection => collection.id === id);
}

export function getStyleCollections<T extends BackingTrackSummary>(catalogue: readonly T[]) {
  return collections.flatMap(collection => {
    const tracks = catalogue.filter(track => styleId(track.style) === collection.id);
    return tracks.length ? [{ ...collection, tracks }] : [];
  });
}
