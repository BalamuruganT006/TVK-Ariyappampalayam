import { getRequestConfig } from "next-intl/server";
import { hasLocale } from "next-intl";
import { routing } from "./routing";

type Messages = Record<string, unknown>;

function isRecord(value: unknown): value is Messages {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function mergeMessages(base: Messages, extra: Messages): Messages {
  const result: Messages = { ...base };
  for (const [key, value] of Object.entries(extra)) {
    result[key] =
      isRecord(value) && isRecord(result[key])
        ? mergeMessages(result[key] as Messages, value)
        : value;
  }
  return result;
}

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  const base = (await import(`../messages/${locale}.json`)).default as Messages;
  const areas = await Promise.all([
    import(`../messages/${locale}.public.json`).catch(() => ({ default: {} })),
    import(`../messages/${locale}.ward.json`).catch(() => ({ default: {} })),
    import(`../messages/${locale}.zonal.json`).catch(() => ({ default: {} })),
    import(`../messages/${locale}.superadmin.json`).catch(() => ({ default: {} })),
  ]);

  const messages = areas.reduce<Messages>(
    (acc, area) => mergeMessages(acc, (area.default ?? {}) as Messages),
    base
  );

  return { locale, messages };
});
