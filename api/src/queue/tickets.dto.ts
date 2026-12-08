import { IsUUID } from 'class-validator';

export class TakeTicketDto {
  @IsUUID('all', { message: 'Alege un serviciu.' })
  serviceId!: string;
}
