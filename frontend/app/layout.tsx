import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Plus_Jakarta_Sans } from 'next/font/google'
import { ThemeProvider } from '@/components/biosign/theme-provider'
import { THEME_STORAGE_KEY } from '@/lib/theme-constants'
import './globals.css'

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
})

export const metadata: Metadata = {
  title: 'BioSign — Smart Attendance, Secure & Seamless',
  description:
    'AI-powered attendance management with face and gesture verification.',
  generator: 'v0.app',
}

export const viewport: Viewport = {
  themeColor: '#5b2d6e',
}

const themeScript = `try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t==='eucalyptus'||t==='lavender'){document.documentElement.dataset.theme=t}}catch(e){}`

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      data-theme="lavender"
      className={`${jakarta.variable} bg-background`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider>{children}</ThemeProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
