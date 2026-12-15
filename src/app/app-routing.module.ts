import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';
import { HomeComponent } from './components/home/home.component';
import { IndexComponent } from './components/index/index.component';
import { RouletteComponent } from './components/roulette/roulette.component';
import { SecretSantaCreateComponent } from './secret-santa/create/secret-santa-create.component';
import { SecretSantaRoomComponent } from './secret-santa/room/secret-santa-room.component';
import { SecretSantaPanelComponent } from './secret-santa/panel/secret-santa-panel.component';

const routes: Routes = [
  { path: '', component: HomeComponent, title: 'Revoltijo' },
  { path: 'loteria', component: IndexComponent, title: 'Lotería | Revoltijo' },
  { path: 'ruleta', component: RouletteComponent, title: 'Ruleta | Revoltijo' },
  { path: 'amigo-secreto', component: SecretSantaCreateComponent, title: 'Amigo secreto | Revoltijo' },
  { path: 'amigo-secreto/:id', component: SecretSantaRoomComponent, title: 'Amigo secreto | Revoltijo' },
  { path: 'amigo-secreto/:id/panel', component: SecretSantaPanelComponent, title: 'Panel | Amigo secreto' },
  // Enlaces viejos: /index era la lotería
  { path: 'index', redirectTo: '/loteria', pathMatch: 'full' },
  { path: '**', redirectTo: '' }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
