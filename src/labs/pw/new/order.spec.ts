import { test } from '@playwright/test';
test('A first-attempt failure', async ({}, info) => { if (info.retry === 0) throw new Error('flaky on purpose'); });
test('B', async () => {});
test('C', async () => {});
