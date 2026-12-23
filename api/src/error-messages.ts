import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ExceptionFilter,
  HttpException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
  ValidationError,
} from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

// C-001: the client reads `message` in Romanian, also for errors the framework raises.
const UNREADABLE_BODY = 'Cererea nu poate fi citită.';
const UNKNOWN_FIELD = 'Cererea conține un câmp necunoscut.';
const BODY_TOO_LARGE = 'Cererea este prea mare.';
const UNKNOWN_ROUTE = 'Adresa nu există.';
const UNEXPECTED = 'A apărut o eroare. Încearcă din nou.';

/** Placed right after the body parsers: their two errors become Romanian answers. */
export function bodyErrors(error: unknown, _request: Request, _response: Response, next: NextFunction): void {
  if (error instanceof SyntaxError) {
    next(new BadRequestException(UNREADABLE_BODY));
  } else if ((error as { type?: unknown }).type === 'entity.too.large') {
    next(new PayloadTooLargeException(BODY_TOO_LARGE));
  } else {
    next(error);
  }
}

/** One field's messages, with those of a nested object such as a push subscription's keys. */
function messagesOf(error: ValidationError): string[] {
  const own = Object.entries(error.constraints ?? {}).map(([rule, message]) => (rule === 'whitelistValidation' ? UNKNOWN_FIELD : message));
  return [...own, ...(error.children ?? []).flatMap(messagesOf)];
}

/** For the global ValidationPipe: the DTO messages as they are, an unknown field in Romanian. */
export function validationErrors(errors: ValidationError[]): BadRequestException {
  return new BadRequestException(errors.flatMap(messagesOf));
}

/** Answers every error the app's way; only an unknown route and an unexpected error get new words. */
@Catch()
export class ErrorMessagesFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionsHandler');

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const request = host.switchToHttp().getRequest<Request>();
    if (response.headersSent) return;

    const answer = this.answerFor(exception, request);
    const body = answer.getResponse();
    response.status(answer.getStatus()).json(typeof body === 'string' ? { statusCode: answer.getStatus(), message: body } : body);
  }

  private answerFor(exception: unknown, request: Request): HttpException {
    if (!(exception instanceof HttpException)) {
      // The details stay in the log; the client gets no raw error or stack trace (AGENTS.md).
      this.logger.error(exception);
      return new InternalServerErrorException(UNEXPECTED);
    }
    // Nest answers a route it does not know with exactly this text, which names the path and Express.
    if (exception instanceof NotFoundException && exception.message === `Cannot ${request.method} ${request.originalUrl}`) {
      return new NotFoundException(UNKNOWN_ROUTE);
    }
    return exception;
  }
}
