// Every device lost its key (app data cleared, Mac reinstalled)? Mint a pairing code straight into D1
// as the Worker's owner, then type it under "Yes, connect it". `npm run pair-code` hits the deployed
// library; add `-- --local` for `npm run dev`.
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const TTL = 10 * 60_000;
const where = process.argv.includes('--local') ? '--local' : '--remote';

const d1 = (sql) => {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', where, '--json', '--command', sql], { encoding: 'utf8' });
  return JSON.parse(out)[0].results;
};

// pair_codes.created_by must name a device; the one seen last is as good as any.
const [device] = d1('SELECT id, name FROM devices ORDER BY last_seen DESC LIMIT 1');
if (!device) {
  console.error('This library has no devices. Start fresh on a device instead.');
  process.exit(1);
}
const code = [...randomBytes(8)].map((b) => CROCKFORD[b & 31]).join('');
const hash = createHash('sha256').update(code).digest('hex');
const expires = Date.now() + TTL;
d1(`INSERT INTO pair_codes (code_hash, created_by, expires) VALUES ('${hash}', '${device.id}', ${expires})`);
console.log(`${code.slice(0, 4)}-${code.slice(4)}  (until ${new Date(expires).toLocaleTimeString()})`);
