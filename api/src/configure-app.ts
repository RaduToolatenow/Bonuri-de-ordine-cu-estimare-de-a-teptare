import { Logger, ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import connectPgSimple from 'connect-pg-simple';
import type { NextFunction, Request, Response } from 'express';
import session from 'express-session';
import { requireEnv } from './env';
import { proxyDiagnosis } from './proxy-diagnosis';

const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000;

/** D-007: everything the page loads comes from this origin (D-001), and no other site may frame it. */
const CONTENT_SECURITY_POLICY =
  "default-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

/** D-007: the security headers of every response; HSTS only in production, which is served over HTTPS. */
export function securityHeaders(isProduction: boolean) {
  return (_request: Request, response: Response, next: NextFunction) => {
    response.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    if (isProduction) {
      response.setHeader('Strict-Transport-Security', 'max-age=31536000');
    }
    next();
  };
}

/** Applies the settings shared by the real server and the tests. Returns the session store. */
export function configureApp(app: NestExpressApplication) {
  const isProduction = process.env.NODE_ENV === 'production';
  if (isProduction) {
    // Render's proxy terminates HTTPS; trusting one hop lets secure cookies through.
    app.set('trust proxy', 1);
    // TEMPORARY (plan of 2026-12-09, part A): the forwarding headers of the first 20 requests.
    const logger = new Logger('ProxyDiagnosis');
    app.use(proxyDiagnosis((line) => logger.log(line), 20));
  }

  // D-007: before the routes and the React build, so every response carries them.
  app.disable('x-powered-by');
  app.use(securityHeaders(isProduction));

  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  const PgStore = connectPgSimple(session);
  const store = new PgStore({ conString: requireEnv('DATABASE_URL'), tableName: 'session' });

  app.use(
    session({
      name: 'sid',
      secret: requireEnv('SESSION_SECRET'),
      store,
      resave: false,
      saveUninitialized: false,
      cookie: { httpOnly: true, sameSite: 'lax', secure: isProduction, maxAge: SESSION_MAX_AGE_MS },
    }),
  );

  return store;
}
