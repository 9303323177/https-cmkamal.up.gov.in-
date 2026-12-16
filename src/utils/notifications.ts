export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  if (Notification.permission === 'granted') return 'granted';
  return Notification.requestPermission();
}

export async function subscribeToWebPush(
  vapidPublicKey: string
): Promise<{ subscription: PushSubscription | null; error?: string }> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return { subscription: null, error: 'Web Push is not supported in this browser.' };
  }
  const permission = await requestBrowserNotificationPermission();
  if (permission !== 'granted') {
    return { subscription: null, error: 'Notification permission was denied.' };
  }

  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  if (existing) {
    return { subscription: existing };
  }

  if (!vapidPublicKey.trim()) {
    return {
      subscription: null,
      error: 'Browser notification permission granted, but VAPID Public Key is needed for background server push.',
    };
  }

  try {
    const keyBytes = urlBase64ToUint8Array(vapidPublicKey.trim());
    const sub = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes.buffer as ArrayBuffer,
    });
    return { subscription: sub };
  } catch (err) {
    return {
      subscription: null,
      error: err instanceof Error ? err.message : 'Failed to subscribe to PushManager.',
    };
  }
}

export async function showLocalSystemNotification(
  title: string,
  body: string,
  url = 'https://cmkamal.up.gov.in/',
  priority: 'priority' | 'high' | 'normal' = 'normal'
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(title, {
        body,
        icon: './icons/icon-192.png',
        badge: './icons/icon-192.png',
        tag: `cmkamal-${priority}`,
        requireInteraction: priority === 'priority',
        data: { url },
      });
      return true;
    }
    new Notification(title, { body, icon: './icons/icon-192.png' });
    return true;
  } catch {
    return false;
  }
}
