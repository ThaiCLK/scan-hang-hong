import crypto from 'node:crypto';
import fs from 'node:fs';

const KDF_ITERATIONS = 120000;
const KEY_LEN = 32; // AES-256

export function encryptConfigToVault(configObj, password) {
  const pass = String(password || '');
  if (!pass) {
    throw new Error('Mật khẩu không được để trống.');
  }

  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(pass, salt, KDF_ITERATIONS, KEY_LEN, 'sha256');

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(configObj), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    version: 1,
    alg: 'aes-256-gcm',
    kdf: 'pbkdf2-sha256',
    iterations: KDF_ITERATIONS,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
    createdAt: new Date().toISOString(),
  };
}

export function decryptVaultFile(vaultPath, password) {
  const pass = String(password || '');
  if (!pass) {
    throw new Error('INVALID_PASSWORD');
  }
  if (!fs.existsSync(vaultPath)) {
    throw new Error('VAULT_NOT_FOUND');
  }

  const vault = JSON.parse(fs.readFileSync(vaultPath, 'utf8'));
  const salt = Buffer.from(vault.salt, 'base64');
  const iv = Buffer.from(vault.iv, 'base64');
  const tag = Buffer.from(vault.tag, 'base64');
  const ciphertext = Buffer.from(vault.ciphertext, 'base64');
  const iterations = Number(vault.iterations || KDF_ITERATIONS);

  const key = crypto.pbkdf2Sync(pass, salt, iterations, KEY_LEN, 'sha256');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);

  try {
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8'));
  } catch {
    throw new Error('INVALID_PASSWORD');
  }
}
