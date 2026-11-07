export function generateTicketNo(now: Date = new Date()) {
  const year = now.getFullYear();
  const seq = Math.floor(Math.random() * 1_000_000);
  return `W-${year}-${String(seq).padStart(6, "0")}`;
}

export function addSlaHours(now: Date = new Date(), hours = 48) {
  return new Date(now.getTime() + hours * 60 * 60 * 1000);
}

export function formatDue(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale === "ta" ? "ta-IN" : "en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}