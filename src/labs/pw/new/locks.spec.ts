import { test, expect } from '@playwright/test';
const stamps: Record<string, [number, number]> = {};
test.describe.configure({ mode: 'parallel' });
for (const name of ['one', 'two']) {
  test.describe(`group ${name}`, () => {
    if (process.env.LOCKED) test.describe.configure({ lock: 'shared-resource' });
    test(`task ${name}`, async ({}, info) => {
      const t0 = Date.now(); await new Promise(r => setTimeout(r, 600)); const t1 = Date.now();
      console.log(`LOCKTEST ${name} start=${t0 % 100000} end=${t1 % 100000} worker=${info.workerIndex}`);
    });
  });
}
