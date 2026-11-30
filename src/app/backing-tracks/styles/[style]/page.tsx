import { notFound } from "next/navigation";
import { getBackingTrackSummaries } from "@/features/backing-tracks/catalogue";
import { CataloguePage } from "@/features/backing-tracks/CataloguePage";
import { getStyleCollections } from "@/features/backing-tracks/styleCollections";
import { pageMetadata } from "@/lib/metadata";

export const dynamicParams = false;

type StylePageProps = { params: Promise<{ style: string }> };

export function generateStaticParams() {
  return getStyleCollections(getBackingTrackSummaries()).map(collection => ({ style: collection.id }));
}

export async function generateMetadata({ params }: StylePageProps) {
  const { style } = await params;
  const collection = getStyleCollections(getBackingTrackSummaries()).find(item => item.id === style);
  if (!collection) notFound();
  return pageMetadata(collection.title, collection.description, collection.href);
}

export default async function Page({ params }: StylePageProps) {
  const { style } = await params;
  return <CataloguePage page={1} genre={style} />;
}
