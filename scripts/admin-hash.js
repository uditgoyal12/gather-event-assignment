import { hashPassword } from '../server/auth.js';

let password = '';
for await (const chunk of process.stdin) password += chunk;
password = password.trim();
if (password.length < 12 || password.length > 128) {
  throw new Error('Supply a password of 12–128 characters via standard input.');
}
console.log(await hashPassword(password));
