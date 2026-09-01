import { DatePipe, KeyValuePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ManufacturingApiService } from '../../core/manufacturing-api.service';
import { StageStatus, TraceabilityResponse } from '../../core/manufacturing.models';

@Component({
  selector: 'app-traceability',
  imports: [DatePipe, FormsModule, KeyValuePipe],
  templateUrl: './traceability.html',
  styleUrl: './traceability.scss',
})
export class Traceability {
  protected readonly api = inject(ManufacturingApiService);
  protected readonly batchNumber = signal('');
  protected readonly trace = signal<TraceabilityResponse | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  protected search() {
    const batchNumber = this.batchNumber().trim();
    if (!batchNumber || this.loading()) return;

    this.loading.set(true);
    this.error.set('');
    this.api
      .getTraceability(batchNumber)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (trace) => this.trace.set(trace),
        error: () => {
          this.trace.set(null);
          this.error.set('Nenhum lote real foi encontrado com esse número.');
        },
      });
  }

  protected updateBatchNumber(event: Event) {
    this.batchNumber.set((event.target as HTMLInputElement).value);
  }

  protected statusLabel(status: StageStatus | TraceabilityResponse['summary']['finalStatus']) {
    const labels: Record<string, string> = {
      APPROVED: 'Aprovado',
      REJECTED: 'Reprovado',
      PENDING: 'Aguardando',
      IN_PROGRESS: 'Em processo',
      COMPLETED_WITH_REJECTIONS: 'Concluído com rejeição',
    };
    return labels[status] ?? status;
  }

  protected measurementLabel(key: string) {
    const labels: Record<string, string> = {
      placementAccuracy: 'Precisão de inserção',
      components: 'Componentes',
      pasteHeight: 'Altura da pasta',
      volume: 'Volume',
      peakTemperature: 'Pico térmico',
      timeAboveLiquidus: 'Tempo acima do liquidus',
      inspectedPoints: 'Pontos inspecionados',
      detectedDefects: 'Defeitos detectados',
      testPoints: 'Pontos de teste',
      resistanceVariance: 'Variação de resistência',
      firmware: 'Firmware',
      testDuration: 'Duração do teste',
    };
    return labels[key] ?? key;
  }
}
