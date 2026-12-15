/**
 * Sorteo del amigo secreto: revuelve a los participantes y a cada uno le toca
 * el siguiente de la lista. Así se forma un solo círculo:
 * nadie se saca a sí mismo y no quedan parejas que se regalan entre ellas.
 */
export function drawPairs<T>(participants: readonly T[]): Array<{ giver: T; receiver: T }> {
  if (participants.length < 3) {
    throw new Error('At least 3 participants are required.');
  }
  const order = [...participants];
  // Fisher-Yates con números aleatorios criptográficos
  for (let i = order.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order.map((giver, i) => ({ giver, receiver: order[(i + 1) % order.length] }));
}

/** Sin letras que se confunden (0/o, 1/l/i): fácil de leer y dictar. 31 símbolos. */
export function shortId(length = 8): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  let id = '';
  for (let i = 0; i < length; i++) {
    id += alphabet[randomInt(alphabet.length)];
  }
  return id;
}

function randomInt(max: number): number {
  // Descarta valores sesgados para que todas las posiciones sean igual de probables
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  do {
    crypto.getRandomValues(buf);
  } while (buf[0] >= limit);
  return buf[0] % max;
}
