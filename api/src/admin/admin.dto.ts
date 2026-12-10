import { ArrayUnique, IsArray, IsBoolean, IsDateString, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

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
