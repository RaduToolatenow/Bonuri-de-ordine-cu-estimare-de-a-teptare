import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { PublicUser } from '../users/public-user';
import { clientIp } from '../client-ip';
import { AuthService } from './auth.service';
import { LoginDto } from './login.dto';
import { RegisterDto } from './register.dto';
import { AuthenticatedRequest, SessionGuard } from './session.guard';
import { SignupService } from './signup.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly signup: SignupService,
  ) {}

  @Post('login')
  @HttpCode(200)
  async login(@Body() body: LoginDto, @Req() request: Request): Promise<PublicUser> {
    return this.startSession(request, await this.authService.validateCredentials(body.email, body.password, clientIp(request)));
  }

  /** D-032: a client's own account, signed in at once. */
  @Post('register')
  async register(@Body() body: RegisterDto, @Req() request: Request): Promise<PublicUser> {
    return this.startSession(request, await this.signup.register(body, clientIp(request)));
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(SessionGuard)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<void> {
    await new Promise<void>((resolve, reject) => request.session.destroy((error) => (error ? reject(error) : resolve())));
    response.clearCookie('sid');
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@Req() request: AuthenticatedRequest): PublicUser {
    return request.user;
  }

  private async startSession(request: Request, user: PublicUser): Promise<PublicUser> {
    // A new session id at login stops an attacker from reusing an id set before login.
    await new Promise<void>((resolve, reject) => request.session.regenerate((error) => (error ? reject(error) : resolve())));
    request.session.userId = user.id;
    return user;
  }
}
