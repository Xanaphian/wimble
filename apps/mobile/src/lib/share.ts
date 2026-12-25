import { Platform, Share } from 'react-native';

/** Telefonun paylaş menüsünü açar; tarayıcıda o yoksa metni kopyalar. */
export async function shareText(message: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (Platform.OS !== 'web' || typeof navigator.share === 'function') {
      await Share.share({ message });
      return 'shared';
    }
  } catch (error) {
    // Kişi menüyü kapattıysa yapacak bir şey yok.
    if ((error as Error).name === 'AbortError') return 'shared';
  }
  try {
    await navigator.clipboard.writeText(message);
    return 'copied';
  } catch {
    return 'failed';
  }
}
