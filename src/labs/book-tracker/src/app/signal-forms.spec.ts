import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form, required, email, minLength } from '@angular/forms/signals';
import { describe, it, expect } from 'vitest';

describe('Signal Forms (Angular 22)', () => {
  it('validates a model-backed form with one schema', () => {
    TestBed.runInInjectionContext(() => {
      const model = signal({ name: '', email: 'not-an-email' });
      const f = form(model, p => { required(p.name); minLength(p.name, 3); email(p.email); });
      const out: string[] = [];
      out.push(`start: form valid=${f().valid()} | name errors=${f.name().errors().map(e => e.kind).join(',') || 'none'} | email errors=${f.email().errors().map(e => e.kind).join(',') || 'none'}`);
      f.name().value.set('Al'); out.push(`name 'Al': name errors=${f.name().errors().map(e => e.kind).join(',') || 'none'}`);
      f.name().value.set('Alice'); f.email().value.set('alice@example.com');
      out.push(`fixed: form valid=${f().valid()} | model=${JSON.stringify(model())}`);
      console.log('SIGNALFORMS\n  ' + out.join('\n  '));
      expect(f().valid()).toBe(true);
    });
  });
});
