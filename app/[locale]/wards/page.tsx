import { redirect } from "next/navigation";

export default async function WardsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect(`/${locale}/superadmin/login`);
}
