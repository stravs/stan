// Prints the SQL that creates the first administrator. See README, "Deploy".
// Usage: node scripts/create-admin.ts "Full Name" email@example.com
// The password comes from the ADMIN_PASSWORD variable, so it stays out of the process list.
import { hashPassword } from 'better-auth/crypto';

const [name, email] = process.argv.slice(2);
const password = process.env.ADMIN_PASSWORD ?? '';
if (!name || !email || password.length < 10) {
	console.error('Usage: ADMIN_PASSWORD=<10+ characters> node scripts/create-admin.ts "Full Name" email@example.com');
	process.exit(1);
}
const q = (value: string) => `'${value.replaceAll("'", "''")}'`;
const id = crypto.randomUUID();
const now = Date.now();
console.log(
	`INSERT INTO users (id, name, email, email_verified, is_admin, active, created_at, updated_at) VALUES (${q(id)}, ${q(name)}, ${q(email.toLowerCase())}, 0, 1, 1, ${now}, ${now}); ` +
		`INSERT INTO accounts (id, account_id, provider_id, user_id, password, created_at, updated_at) VALUES (${q(crypto.randomUUID())}, ${q(id)}, 'credential', ${q(id)}, ${q(await hashPassword(password))}, ${now}, ${now});`,
);
