import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Golden Trust Accounting",
  description: "Petty Cash to Monthly SOPL & SOFP",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
