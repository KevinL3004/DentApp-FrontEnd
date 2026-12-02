import { Routes } from '@angular/router';
import { Inicio } from './features/inicio/inicio';

export const routes: Routes = [
  { path: '', component: Inicio, title: 'Inicio · DentApp' },
  { path: '**', redirectTo: '' },
];
