/** Copia al portapapeles; devuelve false si el navegador no lo permite. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Menú nativo de compartir del teléfono (WhatsApp, Telegram, etc.). */
export const canShare = (): boolean => typeof navigator !== 'undefined' && typeof navigator.share === 'function';

export async function share(title: string, text: string, url: string): Promise<void> {
  try {
    await navigator.share({ title, text, url });
  } catch {
    // El usuario cerró el menú: no es un error
  }
}

export function whatsAppLink(text: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
}
