import { decrypt, encrypt, generateKey } from './crypto';
import { drawPairs, shortId } from './draw';

describe('drawPairs', () => {
  it('nadie se saca a sí mismo y todos dan y reciben exactamente una vez', () => {
    for (let n = 3; n <= 30; n++) {
      const people = Array.from({ length: n }, (_, i) => `P${i}`);
      const pairs = drawPairs(people);

      expect(pairs.length).toBe(n);
      expect(new Set(pairs.map(p => p.giver)).size).toBe(n);
      expect(new Set(pairs.map(p => p.receiver)).size).toBe(n);
      expect(pairs.every(p => p.giver !== p.receiver)).toBe(true);
    }
  });

  it('forma un solo círculo: sin parejas que se regalan entre ellas', () => {
    const people = ['Ana', 'Beto', 'Carla', 'Diego', 'Eva', 'Fito'];
    for (let round = 0; round < 50; round++) {
      const target = new Map(drawPairs(people).map(p => [p.giver, p.receiver]));
      // Recorremos desde Ana: hay que pasar por todos antes de volver a ella
      let current = 'Ana';
      for (let step = 1; step < people.length; step++) {
        current = target.get(current)!;
        expect(current).not.toBe('Ana');
      }
      expect(target.get(current)).toBe('Ana');
    }
  });

  it('pide al menos 3 participantes', () => {
    expect(() => drawPairs(['Ana', 'Beto'])).toThrow();
  });

  it('genera ids cortos distintos', () => {
    const ids = new Set(Array.from({ length: 500 }, shortId));
    expect(ids.size).toBe(500);
  });
});

describe('crypto', () => {
  it('descifra con la misma clave', async () => {
    const key = await generateKey();
    const encrypted = await encrypt('María José', key);
    expect(encrypted.data).not.toContain('María');
    expect(await decrypt(encrypted, key)).toBe('María José');
  });

  it('la clave del link es corta y legible', () => {
    expect(generateKey()).toMatch(/^[a-hj-km-np-z2-9]{12}$/);
  });

  it('sigue leyendo salas viejas con la clave larga', async () => {
    const legacyKey = 'w_Pl6R_DakfcBYMPJ66_8w';
    const encrypted = await encrypt('Beto', legacyKey);
    expect(await decrypt(encrypted, legacyKey)).toBe('Beto');
  });

  it('falla con otra clave', async () => {
    const encrypted = await encrypt('Beto', await generateKey());
    await expect(decrypt(encrypted, await generateKey())).rejects.toBeTruthy();
  });
});
