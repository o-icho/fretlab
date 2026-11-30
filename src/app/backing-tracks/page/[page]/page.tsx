import { notFound } from "next/navigation";
import { CataloguePage, catalogueMetadata } from "@/features/backing-tracks/CataloguePage";
import { getBackingTrackSummaries } from "@/features/backing-tracks/catalogue";
import { queryTracks } from "@/features/backing-tracks/library";

export const dynamicParams = false;

export function generateStaticParams() {
  const { pages } = queryTracks(getBackingTrackSummaries(), { page: 1 });
  return Array.from({ length: pages - 1 }, (_, index) => ({ page: String(index + 2) }));
}

type RouteProps = { params: Promise<{ page: string }> };

async function readPage(params: RouteProps["params"]) {
  const { page } = await params;
  const number = Number(page);
  if (!Number.isSafeInteger(number) || number < 2 || String(number) !== page) notFound();
  return number;
}

export async function generateMetadata({ params }: RouteProps) {
  return catalogueMetadata(await readPage(params));
}

export default async function Page({ params }: RouteProps) {
  return <CataloguePage page={await readPage(params)} />;
}
