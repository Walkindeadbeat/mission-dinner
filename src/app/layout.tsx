import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mission Dinner: The Definitive Food Choice",
  description: "Family restaurant picker for the Riddle family — gluten-free & dairy-free friendly",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-gradient-to-br from-pink-50 via-white to-teal-50 text-slate-800 antialiased">
        {children}
      </body>
    </html>
  );
}
