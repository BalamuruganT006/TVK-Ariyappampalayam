import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/*/file", "/*/track"],
        disallow: ["/api/", "/*/admin", "/*/zonal", "/*/superadmin"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
