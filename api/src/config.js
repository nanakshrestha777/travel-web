import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Load the repo-root .env (shared with docker-compose) when present.
// Variables already set in the environment win.
const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const env = process.env;
const isProd = env.NODE_ENV === 'production';
const isTest = env.NODE_ENV === 'test';

function required(name) {
  const value = env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

const databaseUrl = isTest ? required('TEST_DATABASE_URL') : required('DATABASE_URL');
const jwtSecret = required('JWT_SECRET');
if (jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
if (isProd && /change_me/i.test(jwtSecret)) {
  throw new Error('JWT_SECRET still has the placeholder value; set a real secret');
}

// Shared with the website so it can pass on its visitors' addresses for rate limits (see lib/clientIp.js).
const websiteSecret = env.WEBSITE_SECRET ?? '';
if (websiteSecret && websiteSecret.length < 32) throw new Error('WEBSITE_SECRET must be at least 32 characters');

export const config = {
  env: env.NODE_ENV ?? 'development',
  isProd,
  isTest,
  port: Number(env.API_PORT ?? 4000),
  databaseUrl,
  dbPoolMax: Number(env.DB_POOL_MAX ?? 10),
  dbSsl: env.DB_SSL === 'true',
  jwtSecret,
  jwtExpiresIn: env.JWT_EXPIRES_IN ?? '8h',
  corsOrigins: (env.CORS_ORIGIN ?? 'http://localhost:3000').split(',').map((s) => s.trim()).filter(Boolean),
  // Set to the number of reverse proxies in front of the API so rate limits see real client IPs.
  trustProxy: Number(env.TRUST_PROXY ?? 0),
  proposalExpiryHours: Number(env.PROPOSAL_EXPIRY_HOURS ?? 72),
  websiteSecret,
};
