import test from 'node:test';
import assert from 'node:assert/strict';
import {newSalt,makeKey,sealWith,openWith} from '../src/vault.js';

test('transaction history is encrypted and can only be opened with the vault key',async()=>{
  const salt=newSalt();
  const key=await makeKey('xcard-test-passphrase',salt);
  const rows=[{id:'test-transaction',amount:125.5,direction:'expense',counterparty:'Test Store',reference:'TEST-UTR-001'}];
  const encrypted=await sealWith(key,{items:rows});
  const serialized=JSON.stringify(encrypted);
  assert.equal(serialized.includes('Test Store'),false);
  assert.equal(serialized.includes('TEST-UTR-001'),false);
  assert.deepEqual(await openWith(key,encrypted),{items:rows});
  const otherKey=await makeKey('different-passphrase',salt);
  await assert.rejects(()=>openWith(otherKey,encrypted));
});
