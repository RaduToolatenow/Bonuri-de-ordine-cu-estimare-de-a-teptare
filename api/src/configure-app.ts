import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import connectPgSimple from 'connect-pg-simple';
import { json, urlencoded } from 'express';
import type { NextFunction, Request, Response } from 'express';
import session from 'express-session';
import { CLIENT_IP_FROM_CLOUDFLARE } from './client-ip';
import { requireEnv } from './env';
import { bodyErrors, ErrorMessagesFilter, validationErrors } from './error-messages';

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
    // D-019: behind Cloudflare and Render, the client's address is Cloudflare's CF-Connecting-IP.
    app.set(CLIENT_IP_FROM_CLOUDFLARE, true);
  }

  // D-007: before the routes and the React build, so every response carries them.
  app.disable('x-powered-by');
  app.use(securityHeaders(isProduction));

  app.setGlobalPrefix('api');
  // The app creates the body parsers itself (bodyParser: false), so their errors get Romanian words (C-001).
  app.use(json(), urlencoded({ extended: true }), bodyErrors);
  app.useGlobalFilters(new ErrorMessagesFilter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, exceptionFactory: validationErrors }));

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
