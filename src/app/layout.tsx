import type { Metadata, Viewport } from "next";
import { M_PLUS_1p } from "next/font/google";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#F3F7FD",
};

const mPlus = M_PLUS_1p({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  display: "swap",
  variable: "--font-m-plus",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://knsm-nextplay.vercel.app"),
  title: "KNSM NextPlay",
  description: "やりたいゲーム貼っていくぞおおおおおお",
  openGraph: {
    title: "KNSM NextPlay",
    description: "やりたいゲーム貼っていくぞおおおおおお",
    url: "https://knsm-nextplay.vercel.app",
    siteName: "KNSM NextPlay",
    locale: "ja_JP",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "KNSM NextPlay トップ画面",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "KNSM NextPlay",
    description: "やりたいゲーム貼っていくぞおおおおおお",
    images: ["/og-image.png"],
  },
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja" className={`${mPlus.variable} bg-[#F3F7FD]`}>
      <body className="min-h-screen bg-[#F3F7FD] text-[#2B4865] antialiased font-sans selection:bg-[#CBE3FE] selection:text-[#1F3A56]">
        {children}
      </body>
    </html>
  );
}
