import { ChangeDetectionStrategy, Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Room, SecretSantaError, SecretSantaErrorCode, SecretSantaService } from '../secret-santa.service';
import { canShare, copyText, inviteMessage, inviteTitle, isAppleMobile, share, whatsAppLink } from '../share';

@Component({
  selector: 'app-secret-santa-panel',
  templateUrl: './secret-santa-panel.component.html',
  styleUrls: ['../secret-santa.css', './secret-santa-panel.component.css'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager
})
export class SecretSantaPanelComponent implements OnInit, OnDestroy {
  private readonly secretSanta = inject(SecretSantaService);
  private readonly route = inject(ActivatedRoute);
  private stopWatching?: () => void;
  private destroyed = false;

  private roomId = '';
  readonly key = signal('');
  readonly room = signal<Room | null>(null);
  readonly error = signal<SecretSantaErrorCode | null>(null);
  readonly copied = signal(false);
  readonly canShare = canShare();
  /** En iPhone el botón principal es "Enviar por WhatsApp": su menú de compartir recorta el mensaje */
  readonly whatsAppFirst = isAppleMobile();
  readonly messageCopied = signal(false);
  private copiedMessageTimer?: ReturnType<typeof setTimeout>;

  readonly done = computed(() => {
    const r = this.room();
    return r ? r.participants.filter(p => r.claimed[p.id]) : [];
  });

  readonly pending = computed(() => {
    const r = this.room();
    return r ? r.participants.filter(p => !r.claimed[p.id]) : [];
  });

  readonly isComplete = computed(() => !!this.room() && this.pending().length === 0);

  async ngOnInit(): Promise<void> {
    this.roomId = this.route.snapshot.paramMap.get('id') ?? '';
    // La clave viene en el link del panel o quedó guardada al crear la sala en este dispositivo
    const fromLink = (this.route.snapshot.fragment ?? location.hash.slice(1)).trim();
    this.key.set(fromLink || this.secretSanta.myRoom(this.roomId)?.key || '');

    try {
      const stop = await this.secretSanta.watchRoom(
        this.roomId,
        room => {
          this.room.set(room);
          this.error.set(null);
        },
        e => this.error.set(e.code)
      );
      // Si se salió de la pantalla mientras cargaba, cerramos la conexión de inmediato
      if (this.destroyed) {
        stop();
      } else {
        this.stopWatching = stop;
      }
    } catch (e) {
      this.error.set(e instanceof SecretSantaError ? e.code : 'network');
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopWatching?.();
  }

  participantLink(): string {
    return this.secretSanta.participantLink(this.roomId, this.key());
  }

  async copyLink(): Promise<void> {
    if (await copyText(this.participantLink())) {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2200);
    }
  }

  async shareLink(room: Room): Promise<void> {
    const copied = await share(inviteTitle(room.name), inviteMessage(room.name, room.notes), this.participantLink());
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

  whatsApp(room: Room): string {
    return whatsAppLink(inviteMessage(room.name, room.notes), this.participantLink());
  }
}
