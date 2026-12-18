import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: "https://myvacaplanner.com",
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: "https://myvacaplanner.com/golf-trips",
      lastModified: new Date("2026-12-01"),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: "https://myvacaplanner.com/golf-games",
      lastModified: new Date("2026-12-18"),
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: "https://myvacaplanner.com/bachelorette-trips",
      lastModified: new Date("2026-12-01"),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: "https://myvacaplanner.com/family-reunions",
      lastModified: new Date("2026-12-01"),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: "https://myvacaplanner.com/share-your-story",
      lastModified: new Date("2026-12-15"),
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: "https://myvacaplanner.com/terms",
      lastModified: new Date("2026-11-17"),
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: "https://myvacaplanner.com/privacy",
      lastModified: new Date("2026-11-17"),
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: "https://myvacaplanner.com/refunds",
      lastModified: new Date("2026-11-17"),
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];
}
