import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesContent = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.resolve('firebase-blueprint.json'), 'utf8'));

test('firestore.rules enforces rules_version 2 and global default-deny catch-all', () => {
  assert.match(rulesContent, /rules_version\s*=\s*'2'/);
  assert.match(rulesContent, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('every blueprint collection has a matching security rule block', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.ok(paths.includes('/stores/{storeId}'));
  assert.ok(paths.includes('/stores/{storeId}/staff/{staffId}'));
  assert.ok(paths.includes('/stores/{storeId}/catalog/{itemId}'));
  assert.ok(paths.includes('/stores/{storeId}/shifts/{shiftId}'));
  assert.ok(paths.includes('/stores/{storeId}/orders/{orderId}'));

  assert.match(rulesContent, /match \/stores\/\{storeId\}/);
  assert.match(rulesContent, /match \/staff\/\{staffId\}/);
  assert.match(rulesContent, /match \/catalog\/\{itemId\}/);
  assert.match(rulesContent, /match \/shifts\/\{shiftId\}/);
  assert.match(rulesContent, /match \/orders\/\{orderId\}/);
});

test('all list rules enforce authenticated store owner isolation', () => {
  assert.match(rulesContent, /request\.auth != null/);
  assert.match(rulesContent, /request\.auth\.uid == storeId/);
  const listMatches = rulesContent.match(/allow list:[^;]+;/g) || [];
  assert.equal(listMatches.length, 5);
  for (const rule of listMatches) {
    assert.match(rule, /isStoreOwner\(storeId\)/);
    assert.match(rule, /resource\.data\.ownerId == request\.auth\.uid/);
  }
});

test('terminal states lock closed shifts and refunded/voided orders', () => {
  assert.match(rulesContent, /existing\(\)\.status == 'open'/);
  assert.match(rulesContent, /existing\(\)\.status in \['completed', 'partially_refunded'\]/);
});
