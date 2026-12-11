import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/config";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const now = new Date();
  const paths = ["/ta", "/en", "/ta/file", "/en/file", "/ta/track", "/en/track"];
  return paths.map((path) => ({
    url: `${base}${path}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: path === "/ta" || path === "/en" ? 1 : 0.7,
  }));
}
