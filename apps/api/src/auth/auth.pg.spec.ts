/**
 * Real-Postgres test for owner provisioning. Skipped unless INTEGRATION_DATABASE_URL points at a
 * database initialised with infra/postgres/init.sql.
 */
import { AuthService } from './auth.service';

const url = process.env.INTEGRATION_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('owner account provisioning against real Postgres', () => {
  const saved = { ...process.env };

  afterEach(() => {
    process.env = { ...saved };
  });

  async function start(email: string, password: string): Promise<AuthService> {
    delete process.env.DATABASE_URL; // hash with a pool-less instance so no connection is left open
    process.env.OWNER_PASSWORD_HASH = new AuthService().hashPassword(password);
    process.env.DATABASE_URL = url;
    process.env.AUTH_SECRET = 'x'.repeat(40);
    process.env.OWNER_EMAIL = email;
    const svc = new AuthService();
    await svc.onModuleInit();
    return svc;
  }

  it('keeps starting and signs in with the new email after OWNER_EMAIL changes', async () => {
    const first = await start('first-owner@example.com', 'first password 123');
    await first.onModuleDestroy();

    const second = await start('second-owner@example.com', 'second password 123');
    try {
      await expect(second.login({ email: 'Second-Owner@example.com', password: 'second password 123' })).resolves.toHaveProperty('accessToken');
      await expect(second.login({ email: 'first-owner@example.com', password: 'first password 123' })).rejects.toThrow('Invalid credentials');
    } finally {
      await second.onModuleDestroy();
    }
  });
});
