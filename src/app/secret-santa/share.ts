/** Copia al portapapeles; devuelve false si el navegador no lo permite. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * En iPhone/iPad, WhatsApp recorta lo que le llega por el menú de compartir y manda solo el link.
 * Ahí conviene que el botón principal sea "Enviar por WhatsApp" (link wa.me con el texto completo).
 * iPadOS se presenta como Mac, por eso también se revisa la pantalla táctil.
 */
export const isAppleMobile = (): boolean =>
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

/** Menú nativo de compartir del teléfono (WhatsApp, Telegram, etc.). */
export const canShare = (): boolean => typeof navigator !== 'undefined' && typeof navigator.share === 'function';

/**
 * Abre el menú de compartir y, al mismo tiempo, copia el mensaje completo.
 * Algunas apps (WhatsApp en iPhone, sobre todo) se quedan solo con el link aunque
 * el texto vaya completo; con el mensaje copiado, la persona puede pegarlo.
 * Devuelve true si se pudo copiar.
 */
export async function share(title: string, text: string, url: string): Promise<boolean> {
  // El link va dentro del texto y no en "url": si se manda aparte, WhatsApp lo descarta todo menos el link
  const message = `${text}\n\n${url}`;
  // Las dos llamadas arrancan en el mismo toque del usuario: el navegador exige eso para compartir
  const copying = copyText(message);
  try {
    await navigator.share({ title, text: message });
  } catch {
    // El usuario cerró el menú: no es un error
  }
  return copying;
}

export function whatsAppLink(text: string, url: string): string {
  // wa.me es el método documentado por WhatsApp. (Se probó whatsapp:// en iPhone y no cambió nada.)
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
