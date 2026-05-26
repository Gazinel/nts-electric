import type { Metadata } from 'next'
export const metadata: Metadata = {
  title: 'NTS ELECTRIC',
  description: 'ระบบจัดการงานช่าง NTS ELECTRIC',
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <head>
        <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;500;600;700&display=swap" rel="stylesheet"/>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"/>
      </head>
      <body style={{ margin: 0, fontFamily: "'Sarabun', sans-serif" }}>
        {children}
      </body>
    </html>
  )
}
