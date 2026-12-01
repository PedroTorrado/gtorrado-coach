import type { Metadata, Viewport } from "next";
import "./globals.css";
import { TabBar } from "@/components/tab-bar";
import { ServiceWorker } from "@/components/service-worker";
import { aiEnabled } from "@/lib/ai/flag";

export const metadata: Metadata = {
  title: "Claudio PT",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Claudio PT", statusBarStyle: "black-translucent" },
  icons: { apple: "/icons/claudio-180.png", icon: "/icons/claudio-192.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf9f5" },
    { media: "(prefers-color-scheme: dark)", color: "#262624" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body>
        <main className="mx-auto max-w-xl px-4" style={{ paddingTop: "calc(env(safe-area-inset-top) + 24px)" }}>{children}</main>
        <TabBar ai={aiEnabled()} />
        <ServiceWorker />
      </body>
    </html>
  );
}
