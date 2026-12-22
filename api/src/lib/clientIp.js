// Rate limits must count each visitor on their own.
// The website's server calls the API for its visitors, so every request arrives from the
// same address. The website therefore sends the visitor's address in X-Visitor-IP, together
// with a secret only it knows (X-Website-Secret). Without the right secret the header is
// ignored, so nobody can pretend to be someone else to get around the limits.
import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { ipKeyGenerator } from 'express-rate-limit';
import { config } from '../config.js';

const digest = (value) => createHash('sha256').update(value).digest();

// Compares in constant time, so the secret can't be guessed one letter at a time.
function isWebsiteSecret(value) {
  return Boolean(config.websiteSecret && value) && timingSafeEqual(digest(value), digest(config.websiteSecret));
}

function visitorIp(req) {
  if (!isWebsiteSecret(req.get('x-website-secret'))) return null;
  const ip = req.get('x-visitor-ip')?.trim();
  return ip && isIP(ip) ? ip : null;
}

/** Key for express-rate-limit: the trusted visitor address, otherwise the caller's own address. */
export function rateLimitKey(req) {
  // ipKeyGenerator groups IPv6 addresses by network, so one person can't just switch addresses.
  return ipKeyGenerator(visitorIp(req) ?? req.ip);
}
