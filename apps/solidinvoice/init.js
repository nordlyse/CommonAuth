'use strict';

// A private named volume is shared only by the native app and its gate.
// Never replace existing secrets when the stack starts again.
const { mkdirSync, writeFileSync, chmodSync } = require('node:fs');
const { randomBytes } = require('node:crypto');
const directory = process.env.SECRETS_DIR || '/secrets';
mkdirSync(directory, { recursive: true, mode: 0o700 });
for (const name of ['common_sso_secret', 'install_password']) {
  const file = `${directory}/${name}`;
  try {
    writeFileSync(file, randomBytes(48).toString('base64url') + '\n', { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  chmodSync(file, 0o600);
}
console.log('SolidInvoice private secrets are ready');
