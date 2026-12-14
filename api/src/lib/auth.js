import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db.js';
import { HttpError } from './errors.js';

export const STAFF_ROLES = ['administrator', 'travel_consultant', 'reservation_officer', 'finance', 'manager'];

const BCRYPT_COST = config.isTest ? 4 : 12;
// Compared against when the account does not exist, so login timing does not reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('no-such-account', BCRYPT_COST);

export const hashPassword = (password) => bcrypt.hash(password, BCRYPT_COST);
export const verifyPassword = (password, hash) => bcrypt.compare(password, hash ?? DUMMY_HASH).then((ok) => ok && !!hash);

export function signToken(user) {
  return jwt.sign({ role: user.role }, config.jwtSecret, {
    subject: user.id,
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn,
  });
}

const unauthorized = () => new HttpError(401, 'unauthorized', 'Authentication required');

async function resolveUser(req) {
  const header = req.get('authorization') ?? '';
  if (!header.startsWith('Bearer ')) return null;
  let claims;
  try {
    claims = jwt.verify(header.slice(7), config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new HttpError(401, 'invalid_token', 'Token is invalid or expired');
  }
  // Looked up on every request so suspensions and role changes apply immediately.
  const { rows } = await query(
    'SELECT id, full_name, email, phone, role, status FROM public.users WHERE id = $1',
    [claims.sub],
  );
  const user = rows[0];
  if (!user || user.status !== 'active') throw new HttpError(401, 'invalid_token', 'Account is not active');
  return user;
}

/** Requires a valid bearer token; sets req.user. */
export async function authenticate(req, res, next) {
  req.user = await resolveUser(req);
  if (!req.user) throw unauthorized();
  next();
}

/** Sets req.user when a token is sent, but lets anonymous requests through. */
export async function optionalAuth(req, res, next) {
  req.user = await resolveUser(req);
  next();
}

export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) throw unauthorized();
  if (!roles.includes(req.user.role)) {
    throw new HttpError(403, 'forbidden', 'Your role is not permitted to do this');
  }
  next();
};
