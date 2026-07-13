import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "字幕译制台",
  description: "将 YouTube 字幕翻译为中文并导出 Markdown 与 SRT",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
