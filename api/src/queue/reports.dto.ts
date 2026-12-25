import { IsISO8601, Matches } from 'class-validator';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const BAD_FROM = 'Alege prima zi.';
const BAD_TO = 'Alege ultima zi.';

/** D-029: the first and the last service day of a report, as YYYY-MM-DD in Europe/Bucharest. */
export class ReportQueryDto {
  @Matches(DAY, { message: BAD_FROM })
  @IsISO8601({ strict: true }, { message: BAD_FROM })
  from!: string;

  @Matches(DAY, { message: BAD_TO })
  @IsISO8601({ strict: true }, { message: BAD_TO })
  to!: string;
}
