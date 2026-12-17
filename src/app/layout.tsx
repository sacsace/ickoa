import type { Metadata } from "next";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { LocaleProvider } from "@/components/providers/locale-provider";
import { AuthProvider } from "@/components/providers/session-provider";
import { AlertProvider } from "@/components/providers/alert-provider";
import { rootMetadata } from "@/lib/seo";
import "./globals.css";

export const metadata: Metadata = { ...rootMetadata, manifest: "/manifest.webmanifest" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className="h-full antialiased"
    >
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <ThemeProvider>
          <AuthProvider>
            <LocaleProvider>
              <AlertProvider>{children}</AlertProvider>
            </LocaleProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
