import { ChangeDetectionStrategy, Component, ElementRef, HostListener, inject, OnInit, signal, ViewChild } from '@angular/core';
import {
  MAX_NAME_LENGTH, MAX_NOTES_LENGTH, MAX_PARTICIPANTS, MAX_ROOM_NAME_LENGTH, MIN_PARTICIPANTS, SavedRoom, SecretSantaError, SecretSantaService
} from '../secret-santa.service';
import { canShare, copyText, inviteMessage, inviteTitle, isAppleMobile, share, whatsAppLink } from '../share';

type LinkKind = 'participants' | 'panel';

/** "maría josé" -> "María José". Solo toca la primera letra: "McDonald" se queda igual. */
const capitalizeWords = (text: string): string =>
  text.replace(/(^|\s)(\p{Ll})/gu, (_, space: string, letter: string) => space + letter.toLocaleUpperCase('es'));

@Component({
  selector: 'app-secret-santa-create',
  templateUrl: './secret-santa-create.component.html',
  styleUrls: ['../secret-santa.css', './secret-santa-create.component.css'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager
})
export class SecretSantaCreateComponent implements OnInit {
  private readonly secretSanta = inject(SecretSantaService);
  @ViewChild('nameInput') nameInputRef?: ElementRef<HTMLInputElement>;

  readonly isConfigured = this.secretSanta.isConfigured;
  readonly minParticipants = MIN_PARTICIPANTS;
  readonly maxNameLength = MAX_NAME_LENGTH;
  readonly maxRoomNameLength = MAX_ROOM_NAME_LENGTH;
  readonly maxNotesLength = MAX_NOTES_LENGTH;
  readonly canShare = canShare();
  /** En iPhone el botón principal es "Enviar por WhatsApp": su menú de compartir recorta el mensaje */
  readonly whatsAppFirst = isAppleMobile();
  readonly messageCopied = signal(false);
  private copiedMessageTimer?: ReturnType<typeof setTimeout>;

  roomName = '';
  notes = '';
  newName = '';
  readonly names = signal<string[]>([]);
  readonly nameError = signal('');
  readonly roomNameError = signal('');
  readonly generalError = signal('');
  readonly creating = signal(false);
  readonly createdRoom = signal<SavedRoom | null>(null);
  readonly copied = signal<LinkKind | null>(null);
  readonly myRooms = signal(this.secretSanta.myRooms());
  readonly forgetting = signal<SavedRoom | null>(null);

  ngOnInit(): void {
    // Limpieza de salas vencidas por debajo: no se espera ni se muestra nada
    void this.secretSanta.cleanUpExpiredRooms();
  }

  /** Acepta varios nombres a la vez, separados por coma o salto de línea (útil al pegar una lista) */
  addName(): void {
    const parts = this.newName.split(/[,\n]/).map(n => capitalizeWords(n.trim().replace(/\s+/g, ' '))).filter(Boolean);
    if (parts.length === 0) {
      return;
    }
    this.nameError.set('');
    const current = [...this.names()];
    for (const name of parts) {
      if (current.length >= MAX_PARTICIPANTS) {
        this.nameError.set(`Máximo ${MAX_PARTICIPANTS} participantes.`);
        break;
      }
      if (current.some(n => n.toLowerCase() === name.toLowerCase())) {
        this.nameError.set(`"${name}" ya está en la lista. Si hay dos personas con el mismo nombre, agrega su apellido.`);
        continue;
      }
      current.push(name.slice(0, MAX_NAME_LENGTH));
    }
    if (current.length !== this.names().length) {
      this.names.set(current);
      this.newName = '';
    }
    this.nameInputRef?.nativeElement.focus();
  }

  removeName(index: number): void {
    this.names.update(list => list.filter((_, i) => i !== index));
  }

  clearNameError(): void {
    this.nameError.set('');
  }

  async create(): Promise<void> {
    if (this.creating()) {
      return;
    }
    // Si dejó un nombre escrito sin agregar, lo agregamos por él
    if (this.newName.trim()) {
      this.addName();
    }
    const roomName = this.roomName.trim();
    this.roomNameError.set(roomName ? '' : 'Ponle un nombre a la sala.');
    if (this.names().length < MIN_PARTICIPANTS) {
      this.nameError.set(`Agrega al menos ${MIN_PARTICIPANTS} participantes.`);
    }
    if (!roomName || this.names().length < MIN_PARTICIPANTS) {
      return;
    }

    this.creating.set(true);
    this.generalError.set('');
    try {
      const room = await this.secretSanta.createRoom(roomName, this.names(), this.notes.trim());
      this.createdRoom.set(room);
      this.myRooms.set(this.secretSanta.myRooms());
      window.scrollTo({ top: 0 });
    } catch (e) {
      this.generalError.set(this.errorMessage(e));
    } finally {
      this.creating.set(false);
    }
  }

  // =========================
  // QUITAR SALAS DE ESTE DISPOSITIVO
  // =========================
  askToForget(room: SavedRoom): void {
    this.forgetting.set(room);
  }

  @HostListener('document:keydown.escape')
  cancelForget(): void {
    this.forgetting.set(null);
  }

  /** Solo la quita de la lista local: la sala en Firestore sigue igual */
  confirmForget(): void {
    const room = this.forgetting();
    if (room) {
      this.secretSanta.forgetRoom(room.id);
      this.myRooms.set(this.secretSanta.myRooms());
    }
    this.forgetting.set(null);
  }

  startOver(): void {
    this.createdRoom.set(null);
    this.roomName = '';
    this.notes = '';
    this.names.set([]);
    this.copied.set(null);
  }

  // =========================
  // COMPARTIR
  // =========================
  participantLink(room: SavedRoom): string {
    return this.secretSanta.participantLink(room.id, room.key);
  }

  panelLink(room: SavedRoom): string {
    return this.secretSanta.panelLink(room.id, room.key);
  }

  panelRoute(room: SavedRoom): string {
    return `/amigo-secreto/${room.id}/panel`;
  }

  async copyLink(kind: LinkKind, room: SavedRoom): Promise<void> {
    const url = kind === 'participants' ? this.participantLink(room) : this.panelLink(room);
    if (await copyText(url)) {
      this.copied.set(kind);
      setTimeout(() => this.copied.set(null), 2200);
    }
  }

  async shareLink(room: SavedRoom): Promise<void> {
    const copied = await share(inviteTitle(room.name), inviteMessage(room.name, room.notes), this.participantLink(room));
    this.flashCopiedMessage(copied);
  }

  /** Muestra unos segundos el aviso de que el mensaje completo quedó copiado */
  private flashCopiedMessage(copied: boolean): void {
    if (!copied) {
      return;
    }
    clearTimeout(this.copiedMessageTimer);
    this.messageCopied.set(true);
    this.copiedMessageTimer = setTimeout(() => this.messageCopied.set(false), 12000);
  }

  whatsApp(room: SavedRoom): string {
    return whatsAppLink(inviteMessage(room.name, room.notes), this.participantLink(room));
  }

  private errorMessage(e: unknown): string {
    if (e instanceof SecretSantaError && e.code === 'not-configured') {
      return 'El amigo secreto todavía no está conectado a la base de datos.';
    }
    return 'No se pudo crear la sala. Revisa tu conexión a internet e intenta de nuevo.';
  }
}
