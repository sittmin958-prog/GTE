// app/layout.tsx (or src/app/layout.tsx)
import type { Metadata } from "next";
import "./globals.css"; // Remove this line if you don't have a globals.css file

export const metadata: Metadata = {
  title: "Golden Trust Accounting",
  description: "Accounting services",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
