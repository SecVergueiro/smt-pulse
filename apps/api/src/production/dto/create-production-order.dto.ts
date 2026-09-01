import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Min,
} from 'class-validator';

export class CreateProductionOrderDto {
  @IsString()
  @Length(3, 40)
  orderNumber!: string;

  @IsString()
  @Length(2, 60)
  productCode!: string;

  @IsString()
  @Length(2, 160)
  productName!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  plannedQuantity!: number;

  @IsString()
  @Length(3, 50)
  batchNumber!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  batchQuantity!: number;

  @IsOptional()
  @IsDateString()
  plannedStartAt?: string;
}
