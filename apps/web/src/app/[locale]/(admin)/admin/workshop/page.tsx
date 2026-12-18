import { redirect } from "next/navigation";

/** The workshop location lives in Settings → Workshop now. */
export default async function WorkshopPage({ params }: PageProps<"/[locale]/admin/workshop">) {
  const { locale } = await params;
  redirect(`/${locale}/admin/settings?tab=workshop`);
}
