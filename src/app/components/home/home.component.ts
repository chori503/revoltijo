import { ChangeDetectionStrategy, Component } from '@angular/core';
import LoteriaData from '../../LoteriaData.json';

const CARDS_PATH = './assets/img/cards/';
const FAN_SIZE = 3;

interface FanCard {
  src: string;
  alt: string;
}

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.css'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager
})
export class HomeComponent {
  /** Tres cartas del mazo al azar: cada visita muestra una portada distinta */
  readonly fanCards: FanCard[] = pickRandom(LoteriaData, FAN_SIZE).map(card => ({
    src: CARDS_PATH + card.imageName,
    alt: card.name
  }));
}

/** Toma n elementos distintos al azar (Fisher-Yates parcial) */
function pickRandom<T>(items: readonly T[], n: number): T[] {
  const pool = [...items];
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(Math.random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, n);
}
