import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../src/auth/password.js';

describe('password hashing', () => {
  it('verifies the correct password', async () => {
    const hash = await hashPassword('s3cret-password');
    assert.equal(await verifyPassword('s3cret-password', hash), true);
  });

  it('rejects a wrong password', async () => {
    const hash = await hashPassword('s3cret-password');
    assert.equal(await verifyPassword('s3cret-passworD', hash), false);
  });

  it('salts every hash differently', async () => {
    const [a, b] = await Promise.all([hashPassword('same'), hashPassword('same')]);
    assert.notEqual(a, b);
  });

  it('handles unicode passwords', async () => {
    const hash = await hashPassword('pässwörd-🔑');
    assert.equal(await verifyPassword('pässwörd-🔑', hash), true);
    assert.equal(await verifyPassword('passwörd-🔑', hash), false);
  });

  it('returns false instead of throwing for malformed hashes', async () => {
    for (const bad of ['', 'garbage', 'bcrypt$1$2$3$aaaa$bbbb', 'scrypt$16384$8$1$$']) {
      assert.equal(await verifyPassword('anything', bad), false, bad);
    }
  });
});
