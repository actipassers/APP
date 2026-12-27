import "@fontsource/poppins/300.css";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./globals.css";
import type { Metadata } from "next";
import FontSizeController from "@/components/FontSizeController";

export const metadata: Metadata = {
  title: "ACTI Control Center — Membership Portal",
  description:
    "Official membership portal for program passers. Apply, pay, and track your certificate and membership ID.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-font-size="medium">
      <body className="font-sans bg-slate-50 text-slate-800 min-h-screen antialiased">
        <FontSizeController />
        {children}
      </body>
    </html>
  );
}
