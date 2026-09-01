import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ManufacturingApiService } from './core/manufacturing-api.service';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly api = inject(ManufacturingApiService);
  protected readonly connectionLabel = computed(() => {
    const labels = {
      checking: 'Verificando API',
      connected: 'API conectada',
      disconnected: 'API indisponível',
    };
    return labels[this.api.connectionState()];
  });
}
