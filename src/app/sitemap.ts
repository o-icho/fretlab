import type { MetadataRoute } from "next";
import { getAllArticles } from "@/features/articles/lib/articles";
import { sitemapEntries } from "@/lib/sitemap";
import { getBackingTrackSummaries } from "@/features/backing-tracks/catalogue";
import { cataloguePagePath, queryTracks } from "@/features/backing-tracks/library";
import { getStyleCollections } from "@/features/backing-tracks/styleCollections";
import { absoluteUrl } from "@/lib/site";
import { isFeatureEnabled } from "@/config/features";
export const dynamic = "force-static";
export default function sitemap(): MetadataRoute.Sitemap {
  const entries = sitemapEntries(getAllArticles());
  if (!isFeatureEnabled("backingTracks")) return entries;

  const tracks = getBackingTrackSummaries();
  const { pages } = queryTracks(tracks, { page: 1 });
  for (let page = 2; page <= pages; page++) {
    entries.push({ url: absoluteUrl(cataloguePagePath(page)) });
  }
  for (const collection of getStyleCollections(tracks)) {
    entries.push({ url: absoluteUrl(collection.href) });
  }
  for (const track of tracks) {
    entries.push({ url: absoluteUrl(`/backing-tracks/${track.slug}/`) });
  }
  return entries;
}
