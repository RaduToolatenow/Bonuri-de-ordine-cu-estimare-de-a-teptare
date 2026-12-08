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
