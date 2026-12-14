// Creates a user, or sets the password/role of an existing one (the seed staff have no password).
//   npm run user:create -- <email> <role> "<Full Name>"
// The password is read from the USER_PASSWORD environment variable, or prompted for, so it
// never appears in shell history or the process list.
import { createInterface } from 'node:readline/promises';
import { hashPassword } from '../src/lib/auth.js';
import { pool } from '../src/db.js';

const ROLES = ['administrator', 'travel_consultant', 'reservation_officer', 'finance', 'manager', 'partner', 'traveler'];
const [email, role, fullName] = process.argv.slice(2);

if (!email || !ROLES.includes(role)) {
  console.error(`Usage: npm run user:create -- <email> <role> "<Full Name>"\nRoles: ${ROLES.join(', ')}`);
  process.exit(1);
}

let password = process.env.USER_PASSWORD;
if (!password) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  password = await rl.question('Password (min 10 characters, input is visible): ');
  rl.close();
}
if (password.length < 10 || Buffer.byteLength(password) > 72) {
  console.error('Password must be 10-72 characters.');
  process.exit(1);
}

try {
  const { rows } = await pool.query(
    `INSERT INTO public.users (full_name, email, role, password_hash)
     VALUES (COALESCE($1, split_part($2, '@', 1)), $2, $3, $4)
     ON CONFLICT (email) DO UPDATE
       SET password_hash = EXCLUDED.password_hash, role = EXCLUDED.role,
           full_name = COALESCE($1, public.users.full_name), status = 'active'
     RETURNING id, email, role, (xmax = 0) AS created`,
    [fullName ?? null, email, role, await hashPassword(password)]);
  console.log(`${rows[0].created ? 'Created' : 'Updated'} ${rows[0].role} ${rows[0].email} (${rows[0].id})`);
} finally {
  await pool.end();
}
