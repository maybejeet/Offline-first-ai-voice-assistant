// src/app/page.tsx

'use client';

import { useEffect, useState } from 'react';
import VoiceAssistant from '@/components/VoiceAssistant';
import { registerServiceWorker, setupConnectivityListener, isOffline } from '@/lib/serviceWorker';

export default function Home() {
  const [isAppOffline, setIsAppOffline] = useState(false);
  const [swRegistered, setSwRegistered] = useState(false);

  useEffect(() => {
    // Register service worker
    const initServiceWorker = async () => {
      const registration = await registerServiceWorker();
      setSwRegistered(!!registration);
    };

    initServiceWorker();

    // Set initial offline state
    setIsAppOffline(isOffline());

    // Setup connectivity listeners
    const cleanup = setupConnectivityListener(
      () => setIsAppOffline(false),
      () => setIsAppOffline(true)
    );

    return cleanup;
  }, []);

  return (
    <main>
      {/* Offline Banner */}
      {isAppOffline && (
        <div className="bg-yellow-600 text-white px-4 py-2 text-center text-sm">
          <span className="font-medium">You are offline.</span> The app will continue to work for transcription and synthesis, but AI responses require an internet connection.
        </div>
      )}

      {/* Service Worker Status */}
      {!swRegistered && (
        <div className="bg-blue-600 text-white px-4 py-2 text-center text-sm">
          Installing offline capabilities...
        </div>
      )}

      <VoiceAssistant />
    </main>
  );
}
