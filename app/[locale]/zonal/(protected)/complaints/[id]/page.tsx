import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getZonalComplaintDetail } from "@/lib/zonal-actions";
import { createClient } from "@/lib/supabase/server";
import { COMPLAINT_BUCKET } from "@/lib/constants";
import { isDevMode } from "@/lib/config";
import { statusBadge } from "@/components/ui";
import { ComplaintRealtime } from "@/components/complaint-realtime";
import {
  LifecycleStepper,
  SlaProgress,
} from "@/components/admin/complaint-visuals";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "admin.detail" });
  return { title: t("title") };
}

function formatDate(dateStr: string, locale: string) {
  return new Intl.DateTimeFormat(locale === "ta" ? "ta-IN" : "en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(dateStr));
}

function redactPhone(phone: string): string {
  if (phone.length <= 5) return "*".repeat(phone.length);
  return phone.slice(0, phone.length - 5) + "*****";
}

async function getSignedUrl(
  supabase: Awaited<ReturnType<typeof createClient>>,
  path: string
): Promise<string | null> {
  const { data } = await supabase.storage
    .from(COMPLAINT_BUCKET)
    .createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

export default async function ZonalComplaintDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;

  const t = await getTranslations({ locale, namespace: "admin.detail" });
  const tStatus = await getTranslations({ locale, namespace: "status" });
  const tCat = await getTranslations({ locale, namespace: "categories" });
  const tAction = await getTranslations({ locale, namespace: "action" });
  const tp = await getTranslations({ locale, namespace: "process" });
  const tz = await getTranslations({ locale, namespace: "zonal.complaints" });

  const result = await getZonalComplaintDetail(id);

  if (!result.ok) {
    if (result.error === "notFound") notFound();
    return (
      <div className="card p-8 text-center">
        <p className="text-sm text-zinc-500">{result.error}</p>
      </div>
    );
  }

  const complaint = result.data;
  const isOverdue =
    ["NEW", "ASSIGNED", "IN_PROGRESS"].includes(complaint.status) &&
    new Date(complaint.due_at) < new Date();

  const issuePhotos = complaint.photos.filter((p) => p.kind === "issue");
  const proofPhotos = complaint.photos.filter((p) => p.kind === "proof");

  let issuePhotoUrls: Array<string | null>;
  let proofPhotoUrls: Array<string | null>;

  if (isDevMode()) {
    issuePhotoUrls = issuePhotos.map((p) => p.url);
    proofPhotoUrls = proofPhotos.map((p) => p.url);
  } else {
    const supabase = await createClient();
    issuePhotoUrls = await Promise.all(
      issuePhotos.map((p) => getSignedUrl(supabase, p.url))
    );
    proofPhotoUrls = await Promise.all(
      proofPhotos.map((p) => getSignedUrl(supabase, p.url))
    );
  }

  const wardName =
    locale === "ta" ? complaint.ward_name_ta : complaint.ward_name_en;
  const zoneName =
    locale === "ta" ? complaint.zone_name_ta : complaint.zone_name_en;

  return (
    <div className="space-y-6 pb-12">
      <ComplaintRealtime />

      <Link
        href={`/${locale}/zonal/complaints`}
        className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
      >
        ← {t("back")}
      </Link>

      <div className="card p-5">
        <div className="flex flex-wrap items-start gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">
              {t("title")}
            </p>
            <h1 className="mt-1 font-mono text-xl font-bold text-foreground">
              {complaint.ticket_no}
            </h1>
            <p className="mt-1 text-sm text-zinc-500">
              {complaint.ward_number}. {wardName}
              {zoneName ? ` · ${zoneName}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold ${statusBadge[complaint.status]}`}
            >
              {tStatus(complaint.status)}
            </span>
            {isOverdue && (
              <span className="inline-flex items-center rounded-full bg-danger px-3 py-1 text-sm font-bold text-white">
                {tz("overdueLabel")}
              </span>
            )}
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-zinc-500">Filed</dt>
            <dd className="mt-0.5 font-medium text-foreground">
              {formatDate(complaint.created_at, locale)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-zinc-500">Due</dt>
            <dd
              className={`mt-0.5 font-medium ${
                isOverdue ? "text-danger" : "text-foreground"
              }`}
            >
              {formatDate(complaint.due_at, locale)}
            </dd>
          </div>
          {complaint.resolved_at && (
            <div>
              <dt className="text-xs font-medium text-zinc-500">Resolved</dt>
              <dd className="mt-0.5 font-medium text-success">
                {formatDate(complaint.resolved_at, locale)}
              </dd>
            </div>
          )}
        </dl>

        <SlaProgress
          createdAt={complaint.created_at}
          dueAt={complaint.due_at}
          status={complaint.status}
          now={new Date().getTime()}
          labels={{
            used: tp("slaUsed"),
            left: tp("timeLeft"),
            breached: tp("slaBreached"),
            met: tp("slaMet"),
          }}
        />
      </div>

      <LifecycleStepper
        title={tp("title")}
        status={complaint.status}
        labels={{
          NEW: tp("stageFiled"),
          ASSIGNED: tp("stageAssigned"),
          IN_PROGRESS: tp("stageProgress"),
          RESOLVED: tp("stageResolved"),
          CLOSED: tp("stageClosed"),
        }}
        rejectedLabel={tp("stageRejected")}
        currentLabel={tp("currentStage")}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card p-5 space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">
                {tCat("label")}
              </p>
              <p className="mt-1 text-base font-semibold text-foreground">
                {tCat(complaint.category as Parameters<typeof tCat>[0])}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">
                {t("description")}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-foreground whitespace-pre-wrap">
                {complaint.description}
              </p>
            </div>
          </section>

          {issuePhotos.length > 0 && (
            <section aria-labelledby="photos-heading" className="card p-5 space-y-3">
              <h2
                id="photos-heading"
                className="text-base font-semibold text-foreground"
              >
                {t("photos")}
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {issuePhotos.map((photo, i) => {
                  const url = issuePhotoUrls[i];
                  if (!url) return null;
                  return (
                    <a
                      key={photo.id}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block overflow-hidden rounded-lg border border-zinc-200 transition-opacity hover:opacity-90"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={`Issue photo ${i + 1}`}
                        className="aspect-square w-full object-cover"
                      />
                    </a>
                  );
                })}
              </div>
            </section>
          )}

          {proofPhotos.length > 0 && (
            <section
              aria-labelledby="proof-photos-heading"
              className="card p-5 space-y-3"
            >
              <h2
                id="proof-photos-heading"
                className="text-base font-semibold text-foreground"
              >
                {t("proofPhotos")}
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {proofPhotos.map((photo, i) => {
                  const url = proofPhotoUrls[i];
                  if (!url) return null;
                  return (
                    <a
                      key={photo.id}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block overflow-hidden rounded-lg border border-zinc-200 transition-opacity hover:opacity-90"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={`Proof photo ${i + 1}`}
                        className="aspect-square w-full object-cover"
                      />
                    </a>
                  );
                })}
              </div>
            </section>
          )}

          <section
            aria-labelledby="timeline-heading"
            className="card p-5 space-y-4"
          >
            <h2
              id="timeline-heading"
              className="text-base font-semibold text-foreground"
            >
              {t("timeline")}
            </h2>
            {complaint.updates.length === 0 ? (
              <p className="text-sm text-zinc-500">No activity yet.</p>
            ) : (
              <ol className="relative space-y-4 border-l-2 border-zinc-100 pl-5">
                {complaint.updates.map((update) => (
                  <li key={update.id} className="relative">
                    <span className="absolute -left-[1.65rem] mt-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary ring-2 ring-surface">
                      <span className="sr-only">•</span>
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {tAction(
                          update.action as Parameters<typeof tAction>[0]
                        )}
                        {update.actor_name && (
                          <span className="ml-1 font-normal text-zinc-500">
                            by {update.actor_name}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        {formatDate(update.created_at, locale)}
                      </p>
                      {update.note && (
                        <p className="mt-1 text-sm text-zinc-600 italic">
                          &ldquo;{update.note}&rdquo;
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section
            aria-labelledby="citizen-heading"
            className="card p-5 space-y-3"
          >
            <h2
              id="citizen-heading"
              className="text-base font-semibold text-foreground"
            >
              {t("citizenInfo")}
            </h2>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs font-medium text-zinc-500">
                  {t("name")}
                </dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {complaint.citizen_name}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-zinc-500">
                  {t("phone")}
                </dt>
                <dd className="mt-0.5 font-mono text-foreground">
                  {redactPhone(complaint.citizen_phone)}
                </dd>
              </div>
            </dl>
          </section>

          {(complaint.lat !== null || complaint.address_text) && (
            <section
              aria-labelledby="location-heading"
              className="card p-5 space-y-3"
            >
              <h2
                id="location-heading"
                className="text-base font-semibold text-foreground"
              >
                {t("location")}
              </h2>
              {complaint.address_text && (
                <p className="text-sm text-zinc-700">
                  {complaint.address_text}
                </p>
              )}
              {complaint.lat !== null && complaint.lng !== null && (
                <div className="space-y-1.5">
                  <p className="text-xs font-zinc-500 font-mono text-zinc-500">
                    {complaint.lat.toFixed(6)}, {complaint.lng.toFixed(6)}
                  </p>
                  <a
                    href={`https://www.google.com/maps?q=${complaint.lat},${complaint.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
                  >
                    🗺 {t("viewMap")} ↗
                  </a>
                </div>
              )}
            </section>
          )}

          {complaint.status === "REJECTED" && complaint.rejection_reason && (
            <section className="card border-danger/30 p-5 space-y-2">
              <h2 className="text-base font-semibold text-danger">
                Rejected
              </h2>
              <p className="text-sm text-zinc-700 italic">
                &ldquo;{complaint.rejection_reason}&rdquo;
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
