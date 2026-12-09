import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Courtier — Tennis club websites and reservations",
  description: "Multi-tenant websites, court operations, guest booking, and pickup-only pro shops for independent tennis clubs."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
