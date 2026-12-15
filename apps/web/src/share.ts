import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';

/**
 * Opens the native Android/iOS share sheet via Capacitor Share (with Copy, WhatsApp, etc.),
 * falling back to Web Share API or clipboard copy on desktop browsers.
 */
export async function shareContent(title: string, text: string): Promise<'SHARED' | 'COPIED'> {
  if (Capacitor.isNativePlatform()) {
    await Share.share({
      title,
      text,
      dialogTitle: title,
    });
    return 'SHARED';
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'SHARED';
    } catch {
      // User cancelled or browser blocked; fall through to clipboard
    }
  }

  await navigator.clipboard?.writeText(text);
  return 'COPIED';
}
