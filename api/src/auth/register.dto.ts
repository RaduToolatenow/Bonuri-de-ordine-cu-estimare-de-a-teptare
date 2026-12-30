import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import { LoginDto } from './login.dto';

/** D-032: what a client gives to create an account, on top of the login fields. No role: the server sets it. */
export class RegisterDto extends LoginDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Scrie numele tău.' })
  @IsNotEmpty({ message: 'Scrie numele tău.' })
  @MaxLength(80, { message: 'Numele are cel mult 80 de caractere.' })
  fullName!: string;

  @MinLength(10, { message: 'Parola are cel puțin 10 caractere.' })
  declare password: string;
}
