import { ArrayUnique, IsArray, IsBoolean, IsDateString, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

const BAD_APPOINTMENT_LENGTH = 'O programare durează între 15 și 30 de minute.';

export class CreateServiceDto {
  @Matches(/^[A-Z]$/, { message: 'Litera serviciului este o singură literă mare (A–Z).' })
  letter!: string;

  @IsString()
  @IsNotEmpty({ message: 'Scrie numele serviciului.' })
  @MaxLength(80, { message: 'Numele are cel mult 80 de caractere.' })
  name!: string;

  @IsInt({ message: 'Durata este un număr de secunde.' })
  @Min(1, { message: 'Durata trebuie să fie pozitivă.' })
  @Max(4 * 60 * 60, { message: 'Durata are cel mult 4 ore.' })
  initialDurationSec!: number;

  /** D-031: left out, the database gives 15. */
  @IsOptional()
  @IsInt({ message: 'O programare durează un număr întreg de minute.' })
  @Min(15, { message: BAD_APPOINTMENT_LENGTH })
  @Max(30, { message: BAD_APPOINTMENT_LENGTH })
  appointmentMin?: number;
}

export class UpdateServiceDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Scrie numele serviciului.' })
  @MaxLength(80, { message: 'Numele are cel mult 80 de caractere.' })
  name?: string;

  @IsOptional()
  @IsInt({ message: 'Durata este un număr de secunde.' })
  @Min(1, { message: 'Durata trebuie să fie pozitivă.' })
  @Max(4 * 60 * 60, { message: 'Durata are cel mult 4 ore.' })
  initialDurationSec?: number;

  @IsOptional()
  @IsInt({ message: 'O programare durează un număr întreg de minute.' })
  @Min(15, { message: BAD_APPOINTMENT_LENGTH })
  @Max(30, { message: BAD_APPOINTMENT_LENGTH })
  appointmentMin?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class CounterDto {
  @IsString()
  @IsNotEmpty({ message: 'Scrie numele ghișeului.' })
  @MaxLength(40, { message: 'Numele are cel mult 40 de caractere.' })
  name!: string;
}

export class UpdateCounterDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Scrie numele ghișeului.' })
  @MaxLength(40, { message: 'Numele are cel mult 40 de caractere.' })
  name?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class CounterServicesDto {
  @IsArray()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  serviceIds!: string[];
}

export class BreakDto {
  @IsDateString({}, { message: 'Scrie ora de început.' })
  startsAt!: string;

  @IsDateString({}, { message: 'Scrie ora de sfârșit.' })
  endsAt!: string;
}

/** D-020: the screen asks for the breaks from today's Bucharest midnight; the server only filters. */
export class BreaksQueryDto {
  @IsDateString({}, { message: 'Alege de când să fie afișate pauzele.' })
  from!: string;
}

/** D-012: the bounds keep the limit useful: at least one ticket, at most a day's window. */
export class TicketRateLimitDto {
  @IsInt()
  @Min(1, { message: 'Limita este de cel puțin un bon.' })
  @Max(1000)
  max!: number;

  @IsInt()
  @Min(1)
  @Max(24 * 60)
  windowMinutes!: number;
}

/** D-015: a ticket is called at least once before it can be absent; 10 calls is past any real use. */
export class AbsentAfterCallsDto {
  @IsInt({ message: 'Numărul de chemări trebuie să fie întreg.' })
  @Min(1, { message: 'Este nevoie de cel puțin o chemare.' })
  @Max(10, { message: 'Cel mult 10 chemări.' })
  calls!: number;
}

export class KioskResetDto {
  @IsInt({ message: 'Numărul de secunde trebuie să fie întreg.' })
  @Min(10, { message: 'Cel puțin 10 secunde.' })
  @Max(300, { message: 'Cel mult 300 de secunde.' })
  seconds!: number;
}

/** D-021: the estimate rule. A window past 90 days or 100 times per group is past any real use. */
export class EstimateRuleDto {
  @IsInt({ message: 'Numărul de zile trebuie să fie întreg.' })
  @Min(1, { message: 'Cel puțin o zi.' })
  @Max(90, { message: 'Cel mult 90 de zile.' })
  windowDays!: number;

  @IsInt({ message: 'Numărul de durate trebuie să fie întreg.' })
  @Min(1, { message: 'Este nevoie de cel puțin o durată.' })
  @Max(100, { message: 'Cel mult 100 de durate.' })
  minSamples!: number;

  @IsInt({ message: 'Percentila trebuie să fie un număr întreg.' })
  @Min(0, { message: 'Percentila este între 0 și 100.' })
  @Max(100, { message: 'Percentila este între 0 și 100.' })
  lowPercentile!: number;

  @IsInt({ message: 'Percentila trebuie să fie un număr întreg.' })
  @Min(0, { message: 'Percentila este între 0 și 100.' })
  @Max(100, { message: 'Percentila este între 0 și 100.' })
  highPercentile!: number;

  // Below 100%, so the short time of the initial duration stays above zero.
  @IsInt({ message: 'Procentul trebuie să fie întreg.' })
  @Min(0, { message: 'Procentul este între 0 și 99.' })
  @Max(99, { message: 'Procentul este între 0 și 99.' })
  initialSpreadPercent!: number;
}

/** D-026: a priority category, such as pregnant women; the name holds at least one letter or digit. */
export class PriorityCategoryDto {
  @IsString()
  @Matches(/\S/, { message: 'Scrie numele categoriei.' })
  @MaxLength(60, { message: 'Numele are cel mult 60 de caractere.' })
  name!: string;
}

export class UpdatePriorityCategoryDto {
  @IsOptional()
  @IsString()
  @Matches(/\S/, { message: 'Scrie numele categoriei.' })
  @MaxLength(60, { message: 'Numele are cel mult 60 de caractere.' })
  name?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class InterleaveDto {
  @IsInt({ message: 'Numărul de bonuri normale este un număr întreg.' })
  @Min(1, { message: 'Între două bonuri prioritare vine cel puțin un bon normal.' })
  normalPerPriority!: number;
}

export class NotifyAheadDto {
  @IsInt({ message: 'Numărul de bonuri este un număr întreg.' })
  @Min(1, { message: 'Anunțul vine când mai este cel puțin un bon înainte.' })
  count!: number;
}

const HOUR = /^([01]\d|2[0-3]):[0-5]\d$/;

/** D-031: when clients book online. Past a year ahead is past any real use. */
export class BookingRuleDto {
  @Matches(HOUR, { message: 'Scrie ora de deschidere, de exemplu 08:00.' })
  opensAt!: string;

  @Matches(HOUR, { message: 'Scrie ora de închidere, de exemplu 20:00.' })
  closesAt!: string;

  @IsInt({ message: 'Numărul de zile trebuie să fie întreg.' })
  @Min(1, { message: 'Cel puțin o zi.' })
  @Max(365, { message: 'Cel mult 365 de zile.' })
  daysAhead!: number;
}

export class AppointmentToleranceDto {
  @IsInt({ message: 'Toleranța este un număr de minute.' })
  @Min(1, { message: 'Toleranța este de cel puțin un minut.' })
  minutes!: number;
}
