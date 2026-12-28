import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('security rules & blueprint structural integrity', () => {
  const rules = readFileSync(resolve('firestore.rules'), 'utf8');
  const blueprint = JSON.parse(
    readFileSync(resolve('firebase-blueprint.json'), 'utf8')
  ) as {
    entities: Record<string, unknown>;
    firestore: Record<string, unknown>;
  };

  test('firestore.rules enforces global default-deny and verified ownership', () => {
    expect(rules).toContain('allow read, write: if false;');
    expect(rules).toContain('request.auth.token.email_verified == true');
    expect(rules).toContain('allow delete: if false;');
  });

  test('firestore.rules locks terminal dispatch states and immutable snapshot fields', () => {
    expect(rules).toContain("!(existing().status in ['completed', 'cancelled'])");
    expect(rules).toContain('isValidDispatchTransition');
    expect(rules).toContain('incoming().uid == existing().uid');
    expect(rules).toContain('incoming().dispatchPin == existing().dispatchPin');
  });

  test('firebase-blueprint.json defines both UserPrivateProfile and DispatchRecord', () => {
    expect(blueprint.entities.UserPrivateProfile).toBeDefined();
    expect(blueprint.entities.DispatchRecord).toBeDefined();
    expect(blueprint.firestore['/users/{userId}/private/{docId}']).toBeDefined();
    expect(
      blueprint.firestore['/users/{userId}/dispatches/{dispatchId}']
    ).toBeDefined();
  });
});
