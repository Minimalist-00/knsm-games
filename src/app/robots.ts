import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // Discord / LINE / SNS プレビュークローラーのみ OGP 取得を許可
      {
        userAgent: [
          "Discordbot",
          "facebookexternalhit",
          "Twitterbot",
          "Slackbot",
          "Line",
          "Linespider",
        ],
        allow: ["/", "/og-image.png", "/icon.png"],
      },
      // 検索エンジンからのインデックスは引き続き拒否
      {
        userAgent: "*",
        disallow: "/",
      },
    ],
  };
}
