import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { InventoryProvider } from "@/context/InventoryContext";
import { PwaServiceWorkerRegistrar } from "@/components/PwaManager";
import { RESIZE_OBSERVER_GUARD_SCRIPT } from "@/lib/resize-observer-guard";

const jakartaSans = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "NR Gear — Office Camera Equipment Inventory",
    template: "%s | NR Gear",
  },
  description:
    "Internal equipment database and checkout management system for office cameras, lenses, lighting, audio, and studio accessories.",
  manifest: "/manifest.json",
  applicationName: "NR Gear",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "NR Gear",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: ["/favicon.ico"],
    apple: [
      {
        url: "/apple-touch-icon.png",
        sizes: "180x180",
      },
    ],
  },
  other: {
    "mobile-web-app-capable": "yes",
    "apple-mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#0c1939",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${jakartaSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F7F7F5] text-[#141413] selection:bg-[#0c1939] selection:text-white">
        <Script
          id="resize-observer-guard"
          strategy="beforeInteractive"
        >
          {RESIZE_OBSERVER_GUARD_SCRIPT}
        </Script>
        <InventoryProvider>
          <PwaServiceWorkerRegistrar />
          {children}
        </InventoryProvider>
      </body>
    </html>
  );
}
