// src/app/layout.tsx

import { Inter } from 'next/font/google'
import './globals.css'
import type { Metadata, Viewport } from 'next'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Voice Assistant - Offline AI Chat',
  description: 'Offline-first voice assistant with local speech recognition and synthesis',
  keywords: ['voice assistant', 'AI', 'speech recognition', 'text to speech', 'offline', 'PWA'],
  authors: [{ name: 'Voice Assistant Team' }],
  creator: 'Voice Assistant Team',
  publisher: 'Voice Assistant Team',
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  manifest: '/manifest.json',
  icons: {
    icon: '/icons/icon-192x192.png',
    shortcut: '/icons/icon-192x192.png',
    apple: '/icons/icon-192x192.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Voice Assistant',
  },
  openGraph: {
    type: 'website',
    siteName: 'Voice Assistant',
    title: 'Voice Assistant - Offline AI Chat',
    description: 'Offline-first voice assistant with local speech recognition and synthesis',
    images: [
      {
        url: '/icons/icon-512x512.png',
        width: 512,
        height: 512,
        alt: 'Voice Assistant Logo',
      },
    ],
  },
  twitter: {
    card: 'summary',
    title: 'Voice Assistant - Offline AI Chat',
    description: 'Offline-first voice assistant with local speech recognition and synthesis',
    images: ['/icons/icon-512x512.png'],
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#1f2937' },
    { media: '(prefers-color-scheme: dark)', color: '#1f2937' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <head>
        {/* Additional PWA meta tags */}
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Voice Assistant" />
        <meta name="msapplication-TileColor" content="#1f2937" />
        <meta name="msapplication-config" content="/browserconfig.xml" />
        
        {/* Preload critical resources */}
        <link rel="preload" href="/models/whisper-base.wasm" as="fetch" crossOrigin="anonymous" />
        <link rel="preload" href="/models/tts-model.wasm" as="fetch" crossOrigin="anonymous" />
      </head>
      <body className={inter.className}>
        {children}
      </body>
    </html>
  )
}