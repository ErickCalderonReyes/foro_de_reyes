import { Routes } from '@angular/router';
import { Captura } from './pages/captura';
import { ConsultaEnVivo } from './pages/consulta';
import { Resultado } from './pages/resultado';
import { Revision } from './pages/revision';
import { Entrevista } from './pages/entrevista';

export const routes: Routes = [
  { path: '', component: Captura, title: 'SI for Visa · Captura' },
  { path: 'consulta/:id', component: ConsultaEnVivo, title: 'SI for Visa · Consulta en vivo' },
  { path: 'resultado/:id', component: Resultado, title: 'SI for Visa · DS-160' },
  { path: 'revision/:id', component: Revision, title: 'SI for Visa · Revisión' },
  { path: 'entrevista/:id', component: Entrevista, title: 'SI for Visa · Ensayo de entrevista' },
  { path: '**', redirectTo: '' },
];
