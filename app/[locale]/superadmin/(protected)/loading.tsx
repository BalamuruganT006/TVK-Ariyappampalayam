import { getTranslations } from "next-intl/server";
import { AdminPageSkeleton } from "@/components/admin/admin-page-skeleton";

export default async function SuperadminLoading() {
  const t = await getTranslations("common");

  return <AdminPageSkeleton label={t("loading")} />;
}
