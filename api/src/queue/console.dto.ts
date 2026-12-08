import { IsUUID } from 'class-validator';

export class PickCounterDto {
  @IsUUID('all', { message: 'Alege un ghișeu.' })
  counterId!: string;
}

export class TransferDto {
  @IsUUID('all', { message: 'Alege un serviciu.' })
  serviceId!: string;
}
