import type { Metadata, Viewport } from "next";
import "./globals.css";
import { BOOT_SCRIPT, PREPAINT_FLAGS } from "@/lib/ui/boot";

export const metadata: Metadata = {
  title: "HisabFlow — Smart Money Tracker",
  description: "Fast, private, ad-free personal expense & income tracker.",
  manifest: "/hisab-flow/manifest.json",
  icons: {
    icon: [
      { url: "/hisab-flow/icon.svg", type: "image/svg+xml" },
      { url: "/hisab-flow/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: { url: "/hisab-flow/icons/apple-touch-icon.png", sizes: "180x180" },
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "HisabFlow",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // no maximumScale: pinch-zoom must stay available (accessibility)
  interactiveWidget: "resizes-content",
  viewportFit: "cover",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#020617" },
  ],
};

// Runs before first paint: sets <html lang/dir> from the saved language ("hf:lang", English when unset),
// then applies the saved theme + font size (written by lib/ui/snapshot.ts
// under "hisabflow:prefs") so there is no white/dark flash on open, and flags whether a saved Home copy
// can be painted at once (lib/ui/boot.ts).
const PREPAINT = `(function(){try{var d=document.documentElement,l=localStorage.getItem("hf:lang");d.lang=l==="ur"?"ur":"en";d.dir=l==="ur"?"rtl":"ltr";}catch(e){}try{var d=document.documentElement,p=JSON.parse(localStorage.getItem("hisabflow:prefs")||"null")||{},t=p.theme||"system",k=t==="black"||t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);if(t==="black")d.classList.add("oled");if(k)d.classList.add("dark");d.style.colorScheme=k?"dark":"light";if(p.fontSize==="sm")d.style.fontSize="14px";else if(p.fontSize==="lg")d.style.fontSize="18px";var c=k?"#020617":"#f8fafc";document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute("content",c)})}catch(e){}${PREPAINT_FLAGS}})()`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" dir="ltr" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREPAINT }} />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        {children}
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </body>
    </html>
  );
}
