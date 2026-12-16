import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Participant, Room, SecretSantaError, SecretSantaErrorCode, SecretSantaService } from '../secret-santa.service';

type Step = 'loading' | 'error' | 'choose' | 'reveal';
/** Duración de la sacudida del regalo antes de revelar (igual que la animación "shake" del CSS) */
const SHAKE_MS = 1100;

@Component({
  selector: 'app-secret-santa-room',
  templateUrl: './secret-santa-room.component.html',
  styleUrls: ['../secret-santa.css', './secret-santa-room.component.css'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager
})
export class SecretSantaRoomComponent implements OnInit {
  private readonly secretSanta = inject(SecretSantaService);
  private readonly route = inject(ActivatedRoute);

  private roomId = '';
  private key = '';

  readonly step = signal<Step>('loading');
  readonly error = signal<SecretSantaErrorCode | null>(null);
  readonly room = signal<Room | null>(null);
  readonly confirming = signal<Participant | null>(null);
  readonly sending = signal(false);
  readonly chooseNotice = signal('');

  /** Resultado: quién eres y a quién le regalas */
  readonly me = signal<Participant | null>(null);
  readonly receiver = signal('');
  readonly flipped = signal(false);
  readonly shaking = signal(false);
  /** Ya había participado desde este dispositivo: se muestra sin el sobre cerrado */
  readonly returning = signal(false);

  readonly claimedCount = computed(() => {
    const r = this.room();
    return r ? r.participants.filter(p => r.claimed[p.id]).length : 0;
  });

  async ngOnInit(): Promise<void> {
    this.roomId = this.route.snapshot.paramMap.get('id') ?? '';
    // La clave viaja después del "#": el navegador nunca la manda a ningún servidor
    this.key = (this.route.snapshot.fragment ?? location.hash.slice(1)).trim();
    if (!this.key) {
      return this.fail('incomplete-link');
    }
    try {
      const room = await this.secretSanta.getRoom(this.roomId);
      this.room.set(room);

      const previous = this.secretSanta.myParticipation(this.roomId);
      const me = previous ? room.participants.find(p => p.id === previous) : undefined;
      if (me && room.claimed[me.id]) {
        await this.showResult(me, true);
      } else {
        this.step.set('choose');
      }
    } catch (e) {
      this.fail(e);
    }
  }

  isClaimed(p: Participant): boolean {
    return !!this.room()?.claimed[p.id];
  }

  choose(p: Participant): void {
    if (this.isClaimed(p)) {
      return;
    }
    this.chooseNotice.set('');
    this.confirming.set(p);
  }

  cancel(): void {
    if (!this.sending()) {
      this.confirming.set(null);
    }
  }

  async confirm(): Promise<void> {
    const p = this.confirming();
    if (!p || this.sending()) {
      return;
    }
    this.sending.set(true);
    try {
      // Primero se descifra y después se marca el nombre: si la clave del link está mal
      // (por ejemplo, se cortó al copiarlo), el nombre no queda gastado
      const receiver = await this.secretSanta.getReceiver(this.roomId, p.id, this.key);
      await this.secretSanta.claim(this.roomId, p.id);
      this.confirming.set(null);
      this.showReceiver(p, receiver, false);
    } catch (e) {
      this.confirming.set(null);
      if (e instanceof SecretSantaError && e.code === 'already-claimed') {
        // Alguien lo eligió mientras tanto: actualizamos la lista y avisamos
        this.chooseNotice.set(`${p.name} ya fue elegido desde otro teléfono. Si eres tú, avísale a quien creó la sala.`);
        this.reloadRoom();
      } else {
        this.fail(e);
      }
    } finally {
      this.sending.set(false);
    }
  }

  /** Primero el regalo se sacude (suspenso) y después se voltea para mostrar el nombre */
  flip(): void {
    if (this.flipped() || this.shaking()) {
      return;
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.flipped.set(true);
      return;
    }
    this.shaking.set(true);
    setTimeout(() => {
      this.shaking.set(false);
      this.flipped.set(true);
    }, SHAKE_MS);
  }

  private async showResult(me: Participant, returning: boolean): Promise<void> {
    this.showReceiver(me, await this.secretSanta.getReceiver(this.roomId, me.id, this.key), returning);
  }

  private showReceiver(me: Participant, receiver: string, returning: boolean): void {
    this.me.set(me);
    this.receiver.set(receiver);
    this.returning.set(returning);
    this.flipped.set(returning);
    this.step.set('reveal');
  }

  private async reloadRoom(): Promise<void> {
    try {
      this.room.set(await this.secretSanta.getRoom(this.roomId));
    } catch {
      // Si falla, la lista se queda como estaba; la regla de Firestore igual evita duplicados
    }
  }

  private fail(e: unknown): void {
    this.error.set(e instanceof SecretSantaError ? e.code : typeof e === 'string' ? e as SecretSantaErrorCode : 'network');
    this.step.set('error');
  }
}
