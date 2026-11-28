import { cleanHash, describeHash } from './auth.service';

describe('owner password hash from host settings', () => {
  const good = `scrypt$${'a'.repeat(32)}$${'b'.repeat(128)}`;

  it('ignores spaces, line breaks and wrapping quotes pasted by mistake', () => {
    expect(cleanHash(`  ${good}\n`)).toBe(good);
    expect(cleanHash(`"${good}"`)).toBe(good);
    expect(cleanHash(`'${good}'`)).toBe(good);
    expect(cleanHash(undefined)).toBe('');
  });

  it('describes the format without revealing the hash', () => {
    expect(describeHash(good)).toBe('OK (scrypt)');
    expect(describeHash('')).toBe('NOT SET');
    const bad = describeHash('PASTE_HASH');
    expect(bad).toMatch(/^INVALID/);
    expect(bad).not.toContain('PASTE_HASH');
  });
});
