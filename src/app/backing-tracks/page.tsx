import { CataloguePage, catalogueMetadata } from "@/features/backing-tracks/CataloguePage";

export const metadata = catalogueMetadata(1);

export default function Page() {
  return <CataloguePage page={1} />;
}
