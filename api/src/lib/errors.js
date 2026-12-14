import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const notFound = (what = 'Resource') => new HttpError(404, 'not_found', `${what} not found`);
export const conflict = (message) => new HttpError(409, 'conflict', message);

const PG_ERRORS = {
  23505: [409, 'conflict', 'A record with these values already exists'],
  23503: [409, 'reference_error', 'A referenced record does not exist, or this record is still in use'],
  23502: [400, 'validation_error', 'A required value is missing'],
  '23P01': [409, 'conflict', 'The record overlaps an existing one'],
  '22P02': [400, 'validation_error', 'A value has an invalid format'],
  22007: [400, 'validation_error', 'A date or time value is invalid'],
  22008: [400, 'validation_error', 'A date or time value is out of range'],
  22003: [400, 'validation_error', 'A number is out of range'],
  42501: [403, 'forbidden', 'Not permitted'],
};

function send(res, status, code, message, details) {
  res.status(status).json({ error: { code, message, ...(details ? { details } : {}) } });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) return send(res, err.status, err.code, err.message, err.details);
  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    return send(res, 400, 'validation_error', 'Request validation failed', details);
  }
  if (err.type === 'entity.parse.failed') return send(res, 400, 'invalid_json', 'Request body is not valid JSON');
  if (err.type === 'entity.too.large') return send(res, 413, 'payload_too_large', 'Request body is too large');

  // Business rules raised by database triggers and CHECK constraints.
  if (err.code === '23514') {
    const message = err.constraint ? `Rule violated: ${err.constraint}` : err.message;
    return send(res, 422, 'rule_violation', message);
  }
  const mapped = PG_ERRORS[err.code];
  if (mapped) {
    return send(res, mapped[0], mapped[1], mapped[2], err.constraint ? { constraint: err.constraint } : undefined);
  }

  console.error(`[${req.method} ${req.originalUrl}]`, err);
  return send(res, 500, 'internal_error', 'Internal server error');
}
