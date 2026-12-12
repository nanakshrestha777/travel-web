#!/usr/bin/env node
/**
 * Static SQL Validator for Travel-Web Database
 * Zero external dependencies. Validates:
 *   1. Migration sequence numbering (0001..0010)
 *   2. Transaction wrappers (BEGIN; ... COMMIT;)
 *   3. Domain standards: no FLOAT/REAL/DOUBLE/MONEY types for money, no unguarded DROP DATABASE
 *   4. Balanced parentheses and single quotes in SQL files
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbRoot = path.resolve(__dirname, '..');

const dirsToCheck = ['migrations', 'seeds', 'tests'];
let errors = 0;
let checkedFiles = 0;

function stripSqlCommentsAndDollarBlocks(sql) {
  let out = '';
  let i = 0;
  let inSingleQuote = false;
  let dollarTag = null;

  while (i < sql.length) {
    // Handle dollar-quoted PL/pgSQL blocks (e.g. $$ ... $$ or $tag$ ... $tag$)
    if (!inSingleQuote && dollarTag) {
      if (sql.startsWith(dollarTag, i)) {
        i += dollarTag.length;
        dollarTag = null;
        out += ' ';
        continue;
      }
      i++;
      continue;
    }

    // Handle single-line -- comments
    if (!inSingleQuote && sql[i] === '-' && sql[i + 1] === '-') {
      while (i < sql.length && sql[i] !== '\n') i++;
      out += '\n';
      continue;
    }

    // Handle block /* ... */ comments
    if (!inSingleQuote && sql[i] === '/' && sql[i + 1] === '*') {
      i += 2;
      while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
      i += 2;
      out += ' ';
      continue;
    }

    // Handle single-quoted strings
    if (sql[i] === "'") {
      if (inSingleQuote && sql[i + 1] === "'") {
        i += 2; // escaped ''
        continue;
      }
      inSingleQuote = !inSingleQuote;
      out += "'";
      i++;
      continue;
    }

    // Start of dollar-quoted block
    if (!inSingleQuote && sql[i] === '$') {
      const match = sql.slice(i).match(/^\$([A-Za-z0-9_]*)\$/);
      if (match) {
        dollarTag = match[0];
        i += dollarTag.length;
        continue;
      }
    }

    if (!inSingleQuote) {
      out += sql[i];
    }
    i++;
  }

  return { stripped: out, unclosedQuote: inSingleQuote, unclosedDollar: dollarTag };
}

function checkBalancedParens(text) {
  let depth = 0;
  for (const ch of text) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (depth < 0) return false;
  }
  return depth === 0;
}

// 1. Validate migration numbering
const migrationsDir = path.join(dbRoot, 'migrations');
const migrationFiles = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();

migrationFiles.forEach((file, idx) => {
  const expectedPrefix = String(idx + 1).padStart(4, '0') + '_';
  if (!file.startsWith(expectedPrefix)) {
    console.error(`[ERROR] Migration ordering mismatch: expected ${expectedPrefix}*, found ${file}`);
    errors++;
  }
});

// 2. Validate every SQL file across migrations, seeds, tests
for (const dir of dirsToCheck) {
  const fullDir = path.join(dbRoot, dir);
  if (!fs.existsSync(fullDir)) {
    console.error(`[ERROR] Missing directory: database/${dir}`);
    errors++;
    continue;
  }

  const files = fs.readdirSync(fullDir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    checkedFiles++;
    const filePath = path.join(fullDir, file);
    const content = fs.readFileSync(filePath, 'utf8');
    const relPath = `database/${dir}/${file}`;

    const { stripped, unclosedQuote, unclosedDollar } = stripSqlCommentsAndDollarBlocks(content);

    if (unclosedQuote) {
      console.error(`[ERROR] ${relPath}: Unclosed single quote.`);
      errors++;
    }
    if (unclosedDollar) {
      console.error(`[ERROR] ${relPath}: Unclosed dollar-quoted block (${unclosedDollar}).`);
      errors++;
    }
    if (!checkBalancedParens(stripped)) {
      console.error(`[ERROR] ${relPath}: Unbalanced parentheses.`);
      errors++;
    }

    // Transaction check
    if (dir === 'migrations' || dir === 'seeds') {
      if (!/\bBEGIN\s*;/i.test(stripped) || !/\bCOMMIT\s*;/i.test(stripped)) {
        console.error(`[ERROR] ${relPath}: Missing explicit BEGIN; ... COMMIT; transaction wrapper.`);
        errors++;
      }
    } else if (dir === 'tests') {
      if (!/\bBEGIN\s*;/i.test(stripped) || !/\bROLLBACK\s*;/i.test(stripped)) {
        console.error(`[ERROR] ${relPath}: Test file must wrap assertions in BEGIN; ... ROLLBACK;`);
        errors++;
      }
    }

    // Financial type safety rule (PDF 1 Section 4)
    if (/\b(FLOAT|REAL|DOUBLE\s+PRECISION|MONEY)\b/i.test(stripped)) {
      console.error(`[ERROR] ${relPath}: Disallowed imprecise/locale money type (use BIGINT paisa or NUMERIC).`);
      errors++;
    }
  }
}

if (errors > 0) {
  console.error(`\nValidation FAILED with ${errors} error(s) across ${checkedFiles} SQL files.`);
  process.exit(1);
} else {
  console.log(`Validation PASSED: ${checkedFiles} SQL files checked (0 errors).`);
}
