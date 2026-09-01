import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { catchError, forkJoin, Observable, tap, throwError } from 'rxjs';
import {
  ConnectionState,
  CreateProductionOrderPayload,
  OeeResponse,
  OperationalContext,
  RecordStageResultPayload,
  RejectionResponse,
  TraceabilityResponse,
} from './manufacturing.models';

@Injectable({ providedIn: 'root' })
export class ManufacturingApiService {
  private readonly baseUrl = 'http://localhost:3000/api';
  readonly connectionState = signal<ConnectionState>('checking');

  constructor(private readonly http: HttpClient) {}

  getDashboard(): Observable<{ oee: OeeResponse; rejections: RejectionResponse }> {
    return forkJoin({
      oee: this.http.get<OeeResponse>(`${this.baseUrl}/oee`),
      rejections: this.http.get<RejectionResponse>(`${this.baseUrl}/quality/rejections`),
    }).pipe(this.trackConnection());
  }

  getTraceability(batchNumber: string): Observable<TraceabilityResponse> {
    const normalized = batchNumber.trim().toUpperCase();
    return this.http
      .get<TraceabilityResponse>(
        `${this.baseUrl}/batches/${encodeURIComponent(normalized)}/traceability`,
      )
      .pipe(this.trackConnection());
  }

  getOperationalContext(): Observable<OperationalContext> {
    return this.http
      .get<OperationalContext>(`${this.baseUrl}/operations/context`)
      .pipe(this.trackConnection());
  }

  createProductionOrder(payload: CreateProductionOrderPayload) {
    return this.http
      .post(`${this.baseUrl}/production-orders`, payload)
      .pipe(this.trackConnection());
  }

  recordStageResult(payload: RecordStageResultPayload) {
    return this.http
      .post<TraceabilityResponse>(`${this.baseUrl}/stage-results`, payload)
      .pipe(this.trackConnection());
  }

  private trackConnection<T>() {
    return (source: Observable<T>) =>
      source.pipe(
        tap(() => this.connectionState.set('connected')),
        catchError((error: HttpErrorResponse) => {
          if (error.status === 0 || error.status >= 500) {
            this.connectionState.set('disconnected');
          } else {
            this.connectionState.set('connected');
          }
          return throwError(() => error);
        }),
      );
  }
}
