import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';
import { HomeComponent } from './components/home/home.component';
import { IndexComponent } from './components/index/index.component';
import { RuletaComponent } from './components/ruleta/ruleta.component';

const routes: Routes = [
  { path: '', component: HomeComponent, title: 'Revoltijo' },
  { path: 'loteria', component: IndexComponent, title: 'Lotería | Revoltijo' },
  { path: 'ruleta', component: RuletaComponent, title: 'Ruleta | Revoltijo' },
  // Enlaces viejos: /index era la lotería
  { path: 'index', redirectTo: '/loteria', pathMatch: 'full' },
  { path: '**', redirectTo: '' }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
