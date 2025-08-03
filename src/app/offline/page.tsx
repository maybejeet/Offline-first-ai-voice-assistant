// src/app/offline/page.tsx

'use client';

import { useEffect, useState } from 'react';
import { Wifi, WifiOff, RefreshCw } from 'lucide-react';

export default function OfflinePage() {
  const [isOnline, setIsOnline] = useState(false);

  useEffect(() => {
    const updateOnlineStatus = () => {
      setIsOnline(navigator.onLine);
    };

    updateOnlineStatus();
    
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);

    return () => {
      window.removeEventListener('online', updateOnlineStatus);
      window.removeEventListener('offline', updateOnlineStatus);
    };
  }, []);

  const handleRetry = () => {
    if (navigator.onLine) {
      window.location.href = '/';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 text-white flex items-center justify-center">
      <div className="max-w-md mx-auto text-center px-6">
        <div className="mb-8">
          {isOnline ? (
            <Wifi className="w-16 h-16 mx-auto text-green-500" />
          ) : (
            <WifiOff className="w-16 h-16 mx-auto text-red-500" />
          )}
        </div>

        <h1 className="text-3xl font-bold mb-4">
          {isOnline ? 'Connection Restored!' : 'You\'re Offline'}
        </h1>

        <p className="text-gray-300 mb-8">
          {isOnline 
            ? 'Your internet connection has been restored. You can now return to the app.'
            : 'It looks like you\'re not connected to the internet. The Voice Assistant can still work offline for speech recognition and synthesis, but AI responses require an internet connection.'
          }
        </p>

        <div className="space-y-4">
          <button
            onClick={handleRetry}
            className={`w-full px-6 py-3 rounded-lg font-medium transition-colors flex items-center justify-center space-x-2 ${
              isOnline
                ? 'bg-green-600 hover:bg-green-700 text-white'
                : 'bg-gray-600 hover:bg-gray-700 text-gray-300'
            }`}
          >
            <RefreshCw className="w-5 h-5" />
            <span>{isOnline ? 'Return to App' : 'Try Again'}</span>
          </button>

          <div className="text-sm text-gray-400">
            <p>Offline features available:</p>
            <ul className="list-disc list-inside mt-2 space-y-1">
              <li>Speech recognition (Whisper)</li>
              <li>Text-to-speech synthesis</li>
              <li>Local audio processing</li>
            </ul>
          </div>
        </div>

        <div className="mt-8 pt-8 border-t border-gray-700">
          <p className="text-xs text-gray-500">
            Voice Assistant - Offline-First AI Chat
          </p>
        </div>
      </div>
    </div>
  );
}