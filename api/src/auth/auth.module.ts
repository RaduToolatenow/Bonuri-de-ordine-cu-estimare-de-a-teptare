import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SignupService } from './signup.service';

@Module({ controllers: [AuthController], providers: [AuthService, SignupService] })
export class AuthModule {}
