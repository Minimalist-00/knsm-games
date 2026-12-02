import type { Metadata } from "next";
import { M_PLUS_1p } from "next/font/google";
import "./globals.css";

const mPlus = M_PLUS_1p({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  display: "swap",
  variable: "--font-m-plus",
});

export const metadata: Metadata = {
  title: "KNSM NextPlay",
  description: "KNSM メンバー用ゲーム管理",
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
    <html lang="ja" className={mPlus.variable}>
      <body className="min-h-screen bg-[#F3F7FD] text-[#2B4865] antialiased font-sans selection:bg-[#CBE3FE] selection:text-[#1F3A56]">
        {children}
      </body>
    </html>
  );
}
