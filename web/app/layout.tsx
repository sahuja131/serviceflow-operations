import type { Metadata } from "next";
import "./style.css";

export const metadata: Metadata = {
  title: "ServiceFlow · Work dashboard",
  description: "Local service request and assignment demo with fictional data",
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
