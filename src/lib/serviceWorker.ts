// src/lib/serviceWorker.ts

export const registerServiceWorker = async (): Promise<ServiceWorkerRegistration | null> => {
    if ('serviceWorker' in navigator) {
      try {
        console.log('Registering service worker...');
        
        const registration = await navigator.serviceWorker.register('/sw.js', {
          scope: '/'
        });
  
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                console.log('New service worker installed, page will reload for updates');
                // Optionally show a notification to the user about the update
                if (confirm('A new version is available. Would you like to reload?')) {
                  window.location.reload();
                }
              }
            });
          }
        });
  
        console.log('Service worker registered successfully:', registration);
        return registration;
  
      } catch (error) {
        console.error('Service worker registration failed:', error);
        return null;
      }
    } else {
      console.log('Service workers are not supported');
      return null;
    }
  };
  
  export const unregisterServiceWorker = async (): Promise<boolean> => {
    if ('serviceWorker' in navigator) {
      try {
        const registration = await navigator.serviceWorker.ready;
        const result = await registration.unregister();
        console.log('Service worker unregistered:', result);
        return result;
      } catch (error) {
        console.error('Service worker unregistration failed:', error);
        return false;
      }
    }
    return false;
  };
  
  export const checkForUpdates = async (): Promise<void> => {
    if ('serviceWorker' in navigator) {
      try {
        const registration = await navigator.serviceWorker.ready;
        await registration.update();
        console.log('Checked for service worker updates');
      } catch (error) {
        console.error('Failed to check for updates:', error);
      }
    }
  };
  
  // Utility to check if the app is running offline
  export const isOffline = (): boolean => {
    return !navigator.onLine;
  };
  
  // Listen for online/offline events
  export const setupConnectivityListener = (
    onOnline: () => void,
    onOffline: () => void
  ): (() => void) => {
    const handleOnline = () => {
      console.log('App is back online');
      onOnline();
    };
  
    const handleOffline = () => {
      console.log('App is offline');
      onOffline();
    };
  
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
  
    // Return cleanup function
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  };