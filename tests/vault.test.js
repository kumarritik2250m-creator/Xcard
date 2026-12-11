import test from 'node:test';
import assert from 'node:assert/strict';
import {newSalt,makeKey,sealWith,openWith} from '../src/vault.js';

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


test('random vault key can be wrapped and recovered with recovery wrapping key',async()=>{
  const vault=await (await import('../src/vault.js')).makeVaultKey();
  const salt=newSalt();
  const wrapping=await makeKey('a-long-recovery-secret',salt);
  const envelope=await (await import('../src/vault.js')).wrapVaultKey(vault,wrapping);
  const restored=await (await import('../src/vault.js')).unwrapVaultKey(envelope,wrapping);
  const payload=await sealWith(vault,{secret:'xcard-recovery-test'});
  assert.deepEqual(await openWith(restored,payload),{secret:'xcard-recovery-test'});
});
