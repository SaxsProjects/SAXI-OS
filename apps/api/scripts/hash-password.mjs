// Prints an OWNER_PASSWORD_HASH / STAFF_PASSWORD_HASH value for .env.
//
//   npm run hash-password --workspace=@saxi-os/api            (asks for the password)
//   PASSWORD_TO_HASH=... npm run hash-password --workspace=@saxi-os/api
//
// Same format AuthService verifies: scrypt$<salt>$<derived key>.
import { randomBytes, scryptSync } from 'node:crypto';
import { createInterface } from 'node:readline';

const MIN_LENGTH = 12;

async function readPassword() {
  if (process.env.PASSWORD_TO_HASH) return process.env.PASSWORD_TO_HASH;
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  // Don't echo the password as it is typed.
  rl._writeToOutput = (text) => {
    if (text.includes('Password')) rl.output.write(text);
  };
  const answer = await new Promise((resolve) => rl.question('Password to hash: ', resolve));
  rl.close();
  process.stdout.write('\n');
  return answer;
}

const password = await readPassword();
if (!password || password.length < MIN_LENGTH) {
  console.error(`Use a password of at least ${MIN_LENGTH} characters.`);
  process.exit(1);
}
const salt = randomBytes(16).toString('hex');
const derived = scryptSync(password, salt, 64).toString('hex');
console.log(`scrypt$${salt}$${derived}`);
