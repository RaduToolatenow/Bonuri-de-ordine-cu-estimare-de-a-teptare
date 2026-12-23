import { IsBoolean, IsOptional, IsUUID, Matches } from 'class-validator';

export class PickCounterDto {
  @IsUUID('all', { message: 'Alege un ghișeu.' })
  counterId!: string;
}

export class TransferDto {
  @IsUUID('all', { message: 'Alege un serviciu.' })
  serviceId!: string;
}

/** A ticket's code in a path: its service letter and three digits (A012). */
export class TicketCodeDto {
  @Matches(/^[A-Za-z]\d{3}$/, { message: 'Codul bonului este o literă și trei cifre, de exemplu A012.' })
  code!: string;
}

/** D-026: the marks staff set on a waiting ticket; no category and not urgent clears them. */
export class PriorityMarkDto {
  @IsBoolean({ message: 'Spune dacă bonul este urgent.' })
  urgent!: boolean;

  @IsOptional()
  @IsUUID('all', { message: 'Categoria aleasă nu este disponibilă.' })
  priorityCategoryId?: string | null;
}
