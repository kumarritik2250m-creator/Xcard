import test from 'node:test';
import assert from 'node:assert/strict';
import {newSalt,makeKey,sealWith,openWith,makeVaultKey,makeRecoveryKey,wrapVaultKey,unwrapVaultKey} from '../src/vault.js';

test('AES-GCM cloud payload round-trips',async()=>{
  const salt=newSalt();
  const key=await makeKey('a-long-test-passphrase',salt);
  const original={cards:[{id:'c1',num:'4111111111111111',cvv:'123'}],banks:[{acc:'1234567890'}],transactions:[{amount:10}]};
  const encrypted=await sealWith(key,original);
  assert.equal(typeof encrypted.iv,'string');
  assert.equal(typeof encrypted.data,'string');
  assert.deepEqual(await openWith(key,encrypted),original);
  assert.equal(JSON.stringify(encrypted).includes('4111111111111111'),false);
});

test('wrong passphrase cannot derive a key that decrypts payload',async()=>{
  const salt=newSalt();
  const key=await makeKey('correct-passphrase',salt);
  const encrypted=await sealWith(key,{secret:'do-not-leak'});
  const wrong=await makeKey('incorrect-passphrase',salt);
  await assert.rejects(()=>openWith(wrong,encrypted));
});



test('recovery key wraps and restores the existing vault key',async()=>{
  const vault=await makeVaultKey();
  const recovery=makeRecoveryKey();
  assert.match(recovery,/^[A-F0-9]{8}(-[A-F0-9]{8}){2}$/);
  const salt=newSalt();
  const wrapping=await makeKey(recovery.replace(/-/g,''),salt);
  const envelope=await wrapVaultKey(vault,wrapping);
  const restored=await unwrapVaultKey(envelope,wrapping);
  const payload=await sealWith(vault,{cards:['private-card-data']});
  assert.deepEqual(await openWith(restored,payload),{cards:['private-card-data']});
});

test('incorrect recovery key cannot unwrap the vault key',async()=>{
  const vault=await makeVaultKey();
  const salt=newSalt();
  const correct=await makeKey('correct-recovery-key',salt);
  const envelope=await wrapVaultKey(vault,correct);
  const wrong=await makeKey('wrong-recovery-key',salt);
  await assert.rejects(()=>unwrapVaultKey(envelope,wrong));
});

test('recovery unlock can replace the passphrase wrapper without changing vault data',async()=>{
  const vault=await makeVaultKey();
  const recoverySalt=newSalt();
  const recoveryKey=makeRecoveryKey();
  const recoveryWrapping=await makeKey(recoveryKey.replace(/-/g,''),recoverySalt);
  const recoveryEnvelope=await wrapVaultKey(vault,recoveryWrapping);
  const recovered=await unwrapVaultKey(recoveryEnvelope,await makeKey(recoveryKey.replace(/-/g,''),recoverySalt));
  const payload=await sealWith(vault,{bank:{account:'encrypted'}});
  const newPassphraseSalt=newSalt();
  const newPassphraseWrapping=await makeKey('a-new-long-passphrase',newPassphraseSalt);
  const passphraseEnvelope=await wrapVaultKey(recovered,newPassphraseWrapping);
  const reopened=await unwrapVaultKey(passphraseEnvelope,await makeKey('a-new-long-passphrase',newPassphraseSalt));
  assert.deepEqual(await openWith(reopened,payload),{bank:{account:'encrypted'}});
});
