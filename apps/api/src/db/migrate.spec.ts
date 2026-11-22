import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defaultMigrationsDir, listMigrations } from './migrate';

function dirWith(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'saxi-mig-'));
  for (const [name, sql] of Object.entries(files)) writeFileSync(join(dir, name), sql);
  return dir;
}

describe('listMigrations', () => {
  it('returns migrations sorted by version with checksums', () => {
    const m = listMigrations(dirWith({ '0002_b.sql': 'select 2;', '0001_a.sql': 'select 1;' }));
    expect(m.map((x) => x.version)).toEqual(['0001', '0002']);
    expect(m[0].checksum).toMatch(/^[a-f0-9]{64}$/);
  });

  it('gives CRLF and LF copies of a file the same checksum', () => {
    const [lf] = listMigrations(dirWith({ '0001_a.sql': 'select 1;\nselect 2;\n' }));
    const [crlf] = listMigrations(dirWith({ '0001_a.sql': 'select 1;\r\nselect 2;\r\n' }));
    expect(crlf.checksum).toBe(lf.checksum);
  });

  it('rejects badly named files and duplicate versions', () => {
    expect(() => listMigrations(dirWith({ 'add_stuff.sql': '' }))).toThrow(/Invalid migration file name/);
    expect(() => listMigrations(dirWith({ '0001_a.sql': '', '0001_b.sql': '' }))).toThrow(/Duplicate migration version 0001/);
  });

  it('resolves the repo migrations directory and its files are valid', () => {
    const real = listMigrations(defaultMigrationsDir());
    expect(real.length).toBeGreaterThanOrEqual(1);
    expect(real[0].file).toBe('0001_payments_reconciled_reference_uq.sql');
  });
});
