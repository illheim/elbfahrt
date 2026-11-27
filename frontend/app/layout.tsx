import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/lib/auth/context";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ServiceWorkerRegistration } from "@/components/ServiceWorkerRegistration";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "elb-fahrt.de",
  description: "Mitfahrgelegenheiten im Elbmarsch",
  // Home-screen app on iOS ("Zum Home-Bildschirm"): own window, own name.
  appleWebApp: {
    capable: true,
    title: "elb-fahrt",
    statusBarStyle: "default",
  },
};

// Mobile-first: lock the viewport so iOS doesn't auto-zoom on focused inputs.
// (`maximumScale: 1` is the usual culprit when forms scroll-jump on iOS.)
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  // Matches the white header, so the browser bar / status bar blends in.
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="de"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <AuthProvider>
          <Header />
          {children}
          <Footer />
        </AuthProvider>
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
