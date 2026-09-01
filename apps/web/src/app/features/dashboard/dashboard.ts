import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, switchMap, timer } from 'rxjs';
import { ManufacturingApiService } from '../../core/manufacturing-api.service';
import { OeeResponse, OeeStation, RejectionResponse } from '../../core/manufacturing.models';

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, DecimalPipe],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  protected readonly api = inject(ManufacturingApiService);
  protected readonly oee = signal<OeeResponse | null>(null);
  protected readonly rejections = signal<RejectionResponse | null>(null);
  protected readonly error = signal('');
  protected readonly Math = Math;

  protected readonly bottleneck = computed(() => {
    const stations = (this.oee()?.stations ?? []).filter((station) => station.eventCount > 0);
    return stations.reduce<OeeStation | null>(
      (lowest, station) => (!lowest || station.oee < lowest.oee ? station : lowest),
      null,
    );
  });

  protected readonly firstPassYield = computed(() => {
    const stages = this.rejections()?.stages ?? [];
    const inspectedBoards = stages.reduce((sum, stage) => sum + stage.inspectedBoards, 0);
    const rejectedBoards = stages.reduce((sum, stage) => sum + stage.rejectedBoards, 0);
    return inspectedBoards ? 1 - rejectedBoards / inspectedBoards : null;
  });

  protected readonly totalBoards = computed(() =>
    (this.oee()?.stations ?? []).reduce((sum, station) => sum + station.totalBoards, 0),
  );

  protected readonly worstRejection = computed(() => {
    const stages = (this.rejections()?.stages ?? []).filter(
      (stage) => stage.inspectedBoards > 0,
    );
    return stages.reduce<(typeof stages)[number] | null>(
      (worst, stage) => (!worst || stage.rejectionRate > worst.rejectionRate ? stage : worst),
      null,
    );
  });

  ngOnInit() {
    timer(0, 15_000)
      .pipe(
        switchMap(() =>
          this.api.getDashboard().pipe(
            catchError(() => {
              this.error.set('A API não respondeu. Confirme se o backend e o PostgreSQL estão ativos.');
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ oee, rejections }) => {
        this.error.set('');
        this.oee.set(oee);
        this.rejections.set(rejections);
      });
  }

  protected percent(value: number) {
    return `${(value * 100).toFixed(1)}%`;
  }

  protected stationState(station: OeeStation) {
    if (!station.eventCount) return 'empty';
    if (station.oee >= 0.85) return 'target';
    if (station.oee >= 0.72) return 'attention';
    return 'critical';
  }

  protected stageName(code: string) {
    const names: Record<string, string> = {
      SMT: 'Inserção SMT',
      SPI: 'Inspeção de pasta',
      REFLOW: 'Forno de refusão',
      AOI: 'Inspeção óptica',
      ICT: 'Teste in-circuit',
      FCT: 'Teste funcional',
    };
    return names[code] ?? code;
  }
}
