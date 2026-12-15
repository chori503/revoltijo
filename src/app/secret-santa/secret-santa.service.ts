import { Injectable } from '@angular/core';
import type { Firestore } from 'firebase/firestore';
import { firebaseConfig, isFirebaseConfigured } from '../firebase.config';
import { decrypt, encrypt, Encrypted, generateKey } from './crypto';
import { drawPairs, shortId } from './draw';

export const MIN_PARTICIPANTS = 3;
export const MAX_PARTICIPANTS = 50;
export const MAX_NAME_LENGTH = 40;
export const MAX_ROOM_NAME_LENGTH = 60;
export const MAX_NOTES_LENGTH = 300;
/** Después de este tiempo la sala vence y la app la borra (ver cleanUpExpiredRooms) */
export const ROOM_LIFETIME_DAYS = 180;
const DAY_MS = 24 * 60 * 60 * 1000;
const ROOM_ID_LENGTH = 8;
const MAX_ID_ATTEMPTS = 3;
const CLEANUP_BATCH = 5;
const LAST_CLEANUP_KEY = 'secretSanta.lastCleanup';

const ROOMS = 'rooms';
const ASSIGNMENTS = 'assignments';
const MY_ROOMS_KEY = 'secretSanta.myRooms';
const PARTICIPATIONS_KEY = 'secretSanta.participations';

export interface Participant {
  id: string;
  name: string;
}

export interface Room {
  id: string;
  name: string;
  /** Indicaciones opcionales del anfitrión (monto, fecha, reglas). Vacío si no puso nada. */
  notes: string;
  participants: Participant[];
  /** id del participante -> true cuando ya vio a su amigo secreto */
  claimed: Record<string, boolean>;
}

export interface SavedRoom {
  id: string;
  name: string;
  notes?: string;
  key: string;
  createdAt: number;
}

export type SecretSantaErrorCode = 'not-configured' | 'not-found' | 'already-claimed' | 'incomplete-link' | 'network';

export class SecretSantaError extends Error {
  constructor(readonly code: SecretSantaErrorCode) {
    super(code);
  }
}

/**
 * Salas de amigo secreto en Firestore, sin backend.
 *
 * - rooms/{roomId}: nombre, participantes y quién ya participó (lo ve el anfitrión).
 * - rooms/{roomId}/assignments/{participantId}: a quién le regala, cifrado con la clave del link.
 */
@Injectable({ providedIn: 'root' })
export class SecretSantaService {
  private db?: Promise<Firestore>;

  get isConfigured(): boolean {
    return isFirebaseConfigured();
  }

  // =========================
  // CREAR
  // =========================
  async createRoom(roomName: string, names: string[], notes = ''): Promise<SavedRoom> {
    const { doc, writeBatch, serverTimestamp, Timestamp } = await import('firebase/firestore');
    const db = await this.firestore();

    const participants: Participant[] = names.map(name => ({ id: shortId(), name }));
    const pairs = drawPairs(participants);
    const key = generateKey();
    const expiresAt = Timestamp.fromMillis(Date.now() + ROOM_LIFETIME_DAYS * DAY_MS);
    // Se cifra una sola vez: si el id choca y se reintenta, las asignaciones son las mismas
    const assignments = await Promise.all(pairs.map(async ({ giver, receiver }) =>
      ({ giverId: giver.id, encrypted: await encrypt(receiver.name, key) })));

    // Id corto para un link amigable. Con 31^8 combinaciones es casi imposible que se repita,
    // pero si pasa, la regla de Firestore rechaza el lote (la sala ya existe) y probamos con otro.
    let roomId = '';
    for (let attempt = 1; ; attempt++) {
      roomId = shortId(ROOM_ID_LENGTH);
      const batch = writeBatch(db);
      batch.set(doc(db, ROOMS, roomId), {
        name: roomName,
        ...(notes ? { notes } : {}),
        participants,
        ids: participants.map(p => p.id),
        claimed: {},
        createdAt: serverTimestamp(),
        expiresAt
      });
      for (const { giverId, encrypted } of assignments) {
        batch.set(doc(db, ROOMS, roomId, ASSIGNMENTS, giverId), { ...encrypted, expiresAt });
      }
      try {
        await batch.commit();
        break;
      } catch (e) {
        const taken = (e as { code?: string }).code === 'permission-denied';
        if (!taken || attempt >= MAX_ID_ATTEMPTS) {
          await this.withNetwork(() => Promise.reject(e));
        }
      }
    }

    const saved: SavedRoom = { id: roomId, name: roomName, notes, key, createdAt: Date.now() };
    this.saveMyRoom(saved);
    return saved;
  }

  // =========================
  // LEER
  // =========================
  async getRoom(roomId: string): Promise<Room> {
    const { doc, getDoc } = await import('firebase/firestore');
    const db = await this.firestore();
    const snap = await this.withNetwork(() => getDoc(doc(db, ROOMS, roomId)));
    if (!snap.exists()) {
      throw new SecretSantaError('not-found');
    }
    return this.toRoom(snap.id, snap.data());
  }

  /** Para el panel del anfitrión: avisa cada vez que alguien participa. Devuelve la función para dejar de escuchar. */
  async watchRoom(roomId: string, onChange: (room: Room) => void, onError: (e: SecretSantaError) => void): Promise<() => void> {
    const { doc, onSnapshot } = await import('firebase/firestore');
    const db = await this.firestore();
    return onSnapshot(
      doc(db, ROOMS, roomId),
      snap => snap.exists() ? onChange(this.toRoom(snap.id, snap.data())) : onError(new SecretSantaError('not-found')),
      () => onError(new SecretSantaError('network'))
    );
  }

  // =========================
  // PARTICIPAR
  // =========================
  /** Marca el nombre como usado. En transacción: si dos personas eligen el mismo nombre a la vez, solo una lo consigue. */
  async claim(roomId: string, participantId: string): Promise<void> {
    const { doc, runTransaction } = await import('firebase/firestore');
    const db = await this.firestore();
    const ref = doc(db, ROOMS, roomId);
    await this.withNetwork(() => runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new SecretSantaError('not-found');
      }
      if (snap.data()['claimed']?.[participantId]) {
        throw new SecretSantaError('already-claimed');
      }
      tx.update(ref, { [`claimed.${participantId}`]: true });
    }));
    this.saveParticipation(roomId, participantId);
  }

  async getReceiver(roomId: string, participantId: string, key: string): Promise<string> {
    const { doc, getDoc } = await import('firebase/firestore');
    const db = await this.firestore();
    const snap = await this.withNetwork(() => getDoc(doc(db, ROOMS, roomId, ASSIGNMENTS, participantId)));
    if (!snap.exists()) {
      throw new SecretSantaError('not-found');
    }
    try {
      return await decrypt(snap.data() as Encrypted, key);
    } catch {
      throw new SecretSantaError('incomplete-link');
    }
  }

  // =========================
  // LIMPIEZA
  // =========================
  /**
   * Borra unas pocas salas vencidas (sin TTL, porque el plan gratis no lo incluye).
   * Corre por debajo como mucho una vez al día por dispositivo; si falla, no pasa nada.
   */
  async cleanUpExpiredRooms(): Promise<void> {
    if (!this.isConfigured || !this.cleanupIsDue()) {
      return;
    }
    this.write(LAST_CLEANUP_KEY, Date.now());
    try {
      const { collection, doc, getDocs, limit, query, where, writeBatch, Timestamp } = await import('firebase/firestore');
      const db = await this.firestore();
      // Un día de margen: el reloj del teléfono puede ir adelantado respecto al servidor
      const cutoff = Timestamp.fromMillis(Date.now() - DAY_MS);
      const expired = await getDocs(query(collection(db, ROOMS), where('expiresAt', '<', cutoff), limit(CLEANUP_BATCH)));
      for (const room of expired.docs) {
        const ids: string[] = Array.isArray(room.data()['ids']) ? room.data()['ids'] : [];
        const batch = writeBatch(db);
        ids.forEach(id => batch.delete(doc(db, ROOMS, room.id, ASSIGNMENTS, id)));
        batch.delete(room.ref);
        await batch.commit();
      }
    } catch (e) {
      console.warn('[secret-santa] cleanup skipped', e);
    }
  }

  private cleanupIsDue(): boolean {
    return Date.now() - this.read<number>(LAST_CLEANUP_KEY, 0) > DAY_MS;
  }

  // =========================
  // LINKS
  // =========================
  participantLink(roomId: string, key: string): string {
    return `${this.baseUrl()}amigo-secreto/${roomId}#${key}`;
  }

  panelLink(roomId: string, key: string): string {
    return `${this.baseUrl()}amigo-secreto/${roomId}/panel#${key}`;
  }

  // =========================
  // MEMORIA LOCAL
  // =========================
  /** Salas creadas en este dispositivo. Las vencidas se quitan solas de la lista. */
  myRooms(): SavedRoom[] {
    const all = this.read<SavedRoom[]>(MY_ROOMS_KEY, []);
    const alive = all.filter(r => Date.now() - r.createdAt < ROOM_LIFETIME_DAYS * DAY_MS);
    if (alive.length !== all.length) {
      this.write(MY_ROOMS_KEY, alive);
    }
    return alive;
  }

  myRoom(roomId: string): SavedRoom | undefined {
    return this.myRooms().find(r => r.id === roomId);
  }

  /** En este dispositivo, ¿quién participó en esta sala? Sirve para volver a ver tu resultado. */
  myParticipation(roomId: string): string | undefined {
    return this.read<Record<string, string>>(PARTICIPATIONS_KEY, {})[roomId];
  }

  forgetRoom(roomId: string): void {
    this.write(MY_ROOMS_KEY, this.myRooms().filter(r => r.id !== roomId));
  }

  private saveMyRoom(room: SavedRoom): void {
    this.write(MY_ROOMS_KEY, [room, ...this.myRooms().filter(r => r.id !== room.id)].slice(0, 20));
  }

  private saveParticipation(roomId: string, participantId: string): void {
    const all = this.read<Record<string, string>>(PARTICIPATIONS_KEY, {});
    all[roomId] = participantId;
    this.write(PARTICIPATIONS_KEY, all);
  }

  private read<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }

  private write(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Sin almacenamiento local la sala funciona igual; solo no se recuerda en este dispositivo
    }
  }

  // =========================
  // INTERNOS
  // =========================
  private firestore(): Promise<Firestore> {
    if (!this.isConfigured) {
      return Promise.reject(new SecretSantaError('not-configured'));
    }
    // Firebase se descarga solo al entrar al amigo secreto: la lotería y la ruleta no pagan ese peso
    this.db ??= Promise.all([import('firebase/app'), import('firebase/firestore')])
      .then(([{ initializeApp }, { getFirestore }]) => getFirestore(initializeApp(firebaseConfig)));
    return this.db;
  }

  private async withNetwork<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof SecretSantaError) {
        throw e;
      }
      console.error('[secret-santa]', e);
      throw new SecretSantaError('network');
    }
  }

  private toRoom(id: string, data: Record<string, any>): Room {
    return {
      id,
      name: String(data['name'] ?? ''),
      notes: String(data['notes'] ?? ''),
      participants: Array.isArray(data['participants']) ? data['participants'] : [],
      claimed: data['claimed'] ?? {}
    };
  }

  private baseUrl(): string {
    // Respeta el base-href (/revoltijo/ en GitHub Pages)
    return new URL(document.baseURI).href;
  }
}
