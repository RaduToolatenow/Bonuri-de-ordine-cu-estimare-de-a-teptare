import { IsDateString, IsISO8601, IsUUID, Matches } from 'class-validator';

const BAD_DAY = 'Alege ziua.';
const BAD_SERVICE = 'Alege un serviciu.';

export class SlotsQueryDto {
  @IsUUID('all', { message: BAD_SERVICE })
  serviceId!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: BAD_DAY })
  @IsISO8601({ strict: true }, { message: BAD_DAY })
  day!: string;
}

/** The end is not sent: the length of the service decides it (D-031). */
export class BookingDto {
  @IsUUID('all', { message: BAD_SERVICE })
  serviceId!: string;

  @IsDateString({}, { message: 'Alege ora.' })
  windowStart!: string;
}
