import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.css'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager
})
export class HomeComponent {
  /** Tres cartas reales del mazo para la portada de la lotería */
  readonly fanCards = [
    { src: './assets/img/cards/1_ElGallo.webp', alt: 'El Gallo' },
    { src: './assets/img/cards/23_LaLuna.webp', alt: 'La Luna' },
    { src: './assets/img/cards/27_ElCorazon.webp', alt: 'El Corazón' }
  ];
}
