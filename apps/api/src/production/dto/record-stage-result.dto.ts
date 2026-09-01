import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Min,
} from 'class-validator';

export class RecordStageResultDto {
  @IsString()
  @Length(3, 50)
  batchNumber!: string;

  @IsString()
  @IsIn(['SMT', 'SPI', 'REFLOW', 'AOI', 'ICT', 'FCT'])
  stageCode!: string;

  @IsString()
  @IsIn(['APPROVED', 'REJECTED'])
  status!: 'APPROVED' | 'REJECTED';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  processedQuantity!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  rejectedQuantity!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  plannedDurationMinutes!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  runDurationMinutes!: number;

  @IsOptional()
  @IsDateString()
  completedAt?: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  notes?: string;
}
