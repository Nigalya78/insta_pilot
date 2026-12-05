import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme/theme-provider";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "InstaPilot – AI-Powered Instagram Commerce Platform",
  description:
    "Manage Instagram DMs, AI automation, products, inventory, orders, and shipments in one clean workspace.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full flex flex-col bg-[var(--ip-bg)] text-[var(--ip-text)]">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
