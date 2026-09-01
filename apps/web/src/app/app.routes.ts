import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'dashboard',
    loadComponent: () =>
      import('./features/dashboard/dashboard').then((component) => component.Dashboard),
    title: 'Dashboard | SMT Pulse',
  },
  {
    path: 'operations',
    loadComponent: () =>
      import('./features/operations/operations').then((component) => component.Operations),
    title: 'Apontamento | SMT Pulse',
  },
  {
    path: 'traceability',
    loadComponent: () =>
      import('./features/traceability/traceability').then((component) => component.Traceability),
    title: 'Rastreabilidade | SMT Pulse',
  },
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  { path: '**', redirectTo: 'dashboard' },
];
