import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { ManufacturingApiService } from '../../core/manufacturing-api.service';
import { OperationalContext, StageCode } from '../../core/manufacturing.models';

@Component({
  selector: 'app-operations',
  imports: [ReactiveFormsModule],
  templateUrl: './operations.html',
  styleUrl: './operations.scss',
})
export class Operations implements OnInit {
  private readonly api = inject(ManufacturingApiService);
  private readonly formBuilder = inject(FormBuilder);

  protected readonly context = signal<OperationalContext | null>(null);
  protected readonly selectedBatchNumber = signal('');
  protected readonly loadingContext = signal(true);
  protected readonly savingOrder = signal(false);
  protected readonly savingResult = signal(false);
  protected readonly feedback = signal<{ type: 'success' | 'error'; text: string } | null>(null);

  protected readonly selectedBatch = computed(() =>
    this.context()?.batches.find(
      (batch) => batch.batchNumber === this.selectedBatchNumber(),
    ),
  );

  protected readonly orderForm = this.formBuilder.group({
    orderNumber: this.formBuilder.nonNullable.control('', [Validators.required, Validators.minLength(3)]),
    productCode: this.formBuilder.nonNullable.control('', [Validators.required, Validators.minLength(2)]),
    productName: this.formBuilder.nonNullable.control('', [Validators.required, Validators.minLength(2)]),
    plannedQuantity: [null as number | null, [Validators.required, Validators.min(1)]],
    batchNumber: this.formBuilder.nonNullable.control('', [Validators.required, Validators.minLength(3)]),
  });

  protected readonly resultForm = this.formBuilder.group({
    batchNumber: ['', Validators.required],
    stageCode: this.formBuilder.control<StageCode>('SMT', {
      nonNullable: true,
      validators: Validators.required,
    }),
    status: this.formBuilder.control<'APPROVED' | 'REJECTED'>('APPROVED', {
      nonNullable: true,
      validators: Validators.required,
    }),
    processedQuantity: [null as number | null, [Validators.required, Validators.min(1)]],
    rejectedQuantity: [0, [Validators.required, Validators.min(0)]],
    plannedDurationMinutes: [null as number | null, [Validators.required, Validators.min(0.01)]],
    runDurationMinutes: [null as number | null, [Validators.required, Validators.min(0.01)]],
    notes: [''],
  });

  ngOnInit() {
    this.loadContext();
  }

  protected submitOrder() {
    if (this.orderForm.invalid || this.savingOrder()) {
      this.orderForm.markAllAsTouched();
      return;
    }

    const value = this.orderForm.getRawValue();
    const quantity = Number(value.plannedQuantity);
    this.savingOrder.set(true);
    this.feedback.set(null);
    this.api
      .createProductionOrder({
        orderNumber: value.orderNumber,
        productCode: value.productCode,
        productName: value.productName,
        plannedQuantity: quantity,
        batchNumber: value.batchNumber,
        batchQuantity: quantity,
      })
      .pipe(finalize(() => this.savingOrder.set(false)))
      .subscribe({
        next: () => {
          const batchNumber = value.batchNumber.trim().toUpperCase();
          this.feedback.set({
            type: 'success',
            text: `OP criada. O lote ${batchNumber} está pronto para iniciar em SMT.`,
          });
          this.orderForm.reset();
          this.loadContext(batchNumber);
        },
        error: (error: HttpErrorResponse) => this.showError(error),
      });
  }

  protected submitResult() {
    if (this.resultForm.invalid || this.savingResult() || !this.selectedBatch()?.nextStage) {
      this.resultForm.markAllAsTouched();
      return;
    }

    const value = this.resultForm.getRawValue();
    this.savingResult.set(true);
    this.feedback.set(null);
    this.api
      .recordStageResult({
        batchNumber: value.batchNumber ?? '',
        stageCode: value.stageCode,
        status: value.status,
        processedQuantity: Number(value.processedQuantity),
        rejectedQuantity: Number(value.rejectedQuantity),
        plannedDurationMinutes: Number(value.plannedDurationMinutes),
        runDurationMinutes: Number(value.runDurationMinutes),
        notes: value.notes?.trim() || undefined,
      })
      .pipe(finalize(() => this.savingResult.set(false)))
      .subscribe({
        next: (trace) => {
          const completedStage = value.stageCode;
          const finished = trace.summary.completedStages === trace.summary.totalStages;
          this.feedback.set({
            type: 'success',
            text: finished
              ? `Etapa ${completedStage} salva. O lote concluiu toda a linha.`
              : `Etapa ${completedStage} salva no PostgreSQL. Próxima etapa liberada.`,
          });
          this.resultForm.patchValue({
            status: 'APPROVED',
            rejectedQuantity: 0,
            plannedDurationMinutes: null,
            runDurationMinutes: null,
            notes: '',
          });
          this.loadContext(value.batchNumber ?? '');
        },
        error: (error: HttpErrorResponse) => this.showError(error),
      });
  }

  protected selectBatch(event: Event) {
    this.applyBatch((event.target as HTMLSelectElement).value);
  }

  protected selectStatus(event: Event) {
    const status = (event.target as HTMLSelectElement).value as 'APPROVED' | 'REJECTED';
    this.resultForm.patchValue({
      status,
      rejectedQuantity: status === 'APPROVED' ? 0 : 1,
    });
  }

  protected statusLabel(status: string) {
    const labels: Record<string, string> = {
      PLANNED: 'Planejado',
      IN_PROGRESS: 'Em processo',
      COMPLETED: 'Concluído',
    };
    return labels[status] ?? status;
  }

  private loadContext(preferredBatch?: string) {
    this.loadingContext.set(true);
    this.api
      .getOperationalContext()
      .pipe(finalize(() => this.loadingContext.set(false)))
      .subscribe({
        next: (context) => {
          this.context.set(context);
          const currentSelection = preferredBatch || this.selectedBatchNumber();
          const batch =
            context.batches.find((item) => item.batchNumber === currentSelection.toUpperCase()) ??
            context.batches.find((item) => item.nextStage !== null);
          this.applyBatch(batch?.batchNumber ?? '');
        },
        error: (error: HttpErrorResponse) => this.showError(error),
      });
  }

  private applyBatch(batchNumber: string) {
    const batch = this.context()?.batches.find((item) => item.batchNumber === batchNumber);
    this.selectedBatchNumber.set(batch?.batchNumber ?? '');
    this.resultForm.patchValue({
      batchNumber: batch?.batchNumber ?? '',
      stageCode: batch?.nextStage?.code ?? 'SMT',
      processedQuantity: batch?.quantity ?? null,
    });
  }

  private showError(error: HttpErrorResponse) {
    const responseMessage = error.error?.message;
    const text = Array.isArray(responseMessage)
      ? responseMessage.join(' · ')
      : typeof responseMessage === 'string'
        ? responseMessage
        : 'Não foi possível salvar. Confirme se a API e o PostgreSQL estão ativos.';
    this.feedback.set({ type: 'error', text });
  }
}
