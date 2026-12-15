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
    // El link va dentro del texto y no en "url": si se manda aparte, WhatsApp (y otras apps)
    // se quedan solo con el link y descartan el mensaje
    await navigator.share({ title, text: `${text}\n\n${url}` });
  } catch {
    // El usuario cerró el menú: no es un error
  }
}

export function whatsAppLink(text: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${text}\n\n${url}`)}`;
}

/** Título del menú de compartir */
export const inviteTitle = (roomName: string): string => `Amigo secreto: ${roomName}`;

/** Mensaje de invitación para WhatsApp y el menú de compartir (el link va aparte, al final) */
export function inviteMessage(roomName: string, notes = ''): string {
  return [
    `🎁 ¡Te invitaron a jugar amigo secreto en "${roomName}"!`,
    '',
    'Entra al link, elige tu nombre y descubre a quién te toca regalarle. Solo puedes elegir una vez, así que busca bien el tuyo.',
    ...(notes ? ['', `📝 Indicaciones: ${notes}`] : []),
    '',
    '🤫 Y no le cuentes a nadie quién te salió.'
  ].join('\n');
}
