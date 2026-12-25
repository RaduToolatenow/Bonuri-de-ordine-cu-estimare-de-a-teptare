import { Transform } from 'class-transformer';
import { IsDateString, IsISO8601, IsUUID, Matches } from 'class-validator';

const BAD_DAY = 'Alege ziua.';

/** D-028: the service day whose appointments staff look at, as YYYY-MM-DD in Europe/Bucharest. */
export class AppointmentsQueryDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: BAD_DAY })
  @IsISO8601({ strict: true }, { message: BAD_DAY })
  day!: string;
}

export class AppointmentDto {
  @IsUUID('all', { message: 'Alege un serviciu.' })
  serviceId!: string;

  @IsDateString({}, { message: 'Scrie ora de început.' })
  windowStart!: string;

  @IsDateString({}, { message: 'Scrie ora de sfârșit.' })
  windowEnd!: string;
}

/** The code as the client types it: spaces and small letters are fine. */
export class AppointmentCodeDto {
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\s/g, '').toUpperCase() : value))
  @Matches(/^[0-9A-Z]{6}$/, { message: 'Codul programării are 6 litere și cifre, de exemplu 3F7 A9C.' })
  code!: string;
}
