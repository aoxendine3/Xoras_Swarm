import { SOVRADeepLock } from '../src/lib/security/SOVRADeepLock';

function test() {
  console.log('Generating handshake...');
  const token = SOVRADeepLock.generateHandshake();
  console.log('Token:', token);

  console.log('Validating first use (should be true):');
  console.log(SOVRADeepLock.validateHandshake(token));

  console.log('Validating replay (should be false):');
  console.log(SOVRADeepLock.validateHandshake(token));

  // Test expiration by creating an expired token manually
  const expiredPayload = {
    sovereign: 'SOVRA_CORE',
    jti: 'expired123',
    iat: Math.floor(Date.now() / 1000) - 120,
    exp: Math.floor(Date.now() / 1000) - 60,
  };
  const expiredToken = require('jsonwebtoken').sign(expiredPayload, process.env.HANDSHAKE_SECRET);
  console.log('Validating expired token (should be false):');
  console.log(SOVRADeepLock.validateHandshake(expiredToken));
}

test();
