import type { Metadata, Viewport } from "next";
import { ErrorReporter } from "@/components/launch/ErrorReporter";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Rclinic",
    template: "%s · Rclinic",
  },
  description:
    "Marcações de fisioterapia, terapias e Pilates na Rclinic, em Vagos.",
  applicationName: "Rclinic",
  appleWebApp: {
    capable: true,
    title: "Rclinic",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#083050",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-PT" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">
        {children}
        <ErrorReporter />
      </body>
    </html>
  );
}
