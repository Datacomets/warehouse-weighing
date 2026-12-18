import "./globals.css";
import type { Metadata } from "next";
import { AppExtras } from "@/components/AppExtras";

export const metadata: Metadata = {
  title: "COMETS GR — Goods Receiving",
  description: "ระบบตรวจรับสินค้าเข้าคลัง",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;700;800&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
        />
      </head>
      <body>
        {children}
        <AppExtras />
      </body>
    </html>
  );
}
