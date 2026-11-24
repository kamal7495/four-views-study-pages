import { TestBed } from '@angular/core/testing';
import { Injector, linkedSignal, signal, computed, ChangeDetectionStrategy, Component, ApplicationRef, provideZonelessChangeDetection } from '@angular/core';
import { httpResource, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect } from 'vitest';

describe('Angular 22 features', () => {
  it('linkedSignal resets when its source changes but accepts a user write', () => {
    const colors = signal(['red', 'green', 'blue']);
    const favorite = linkedSignal(() => colors()[0]);
    const log: string[] = [`start=${favorite()}`];
    favorite.set('blue'); log.push(`after set=${favorite()}`);
    colors.set(['cyan', 'magenta']); log.push(`after the list changed=${favorite()}`);
    console.log('LINKED', log.join(' | '));
    expect(favorite()).toBe('cyan');
  });
  it('httpResource exposes status as signals and cancels a pending request', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const id = signal(1);
    const res = TestBed.runInInjectionContext(() => httpResource<{ title: string }>(() => `/api/books/${id()}`));
    const seen: string[] = [];
    const snap = (l: string) => seen.push(`${l}: isLoading=${res.isLoading()} hasValue=${res.hasValue()} error=${res.error() ? 'yes' : 'no'}`);
    TestBed.tick(); snap('after creation');
    const first = http.expectOne('/api/books/1'); first.flush({ title: 'Dune' });
    TestBed.tick(); await Promise.resolve(); TestBed.tick(); snap('after the first response (value=' + JSON.stringify(res.value()) + ')');
    id.set(2); TestBed.tick(); const second = http.expectOne('/api/books/2'); snap('id changed to 2, request in flight');
    id.set(3); TestBed.tick(); const cancelled = second.cancelled; http.expectOne('/api/books/3').flush('boom', { status: 500, statusText: 'Server Error' });
    TestBed.tick(); await Promise.resolve(); TestBed.tick(); snap('after a 500 for id 3');
    seen.push(`the request for id 2 was cancelled when id changed to 3: ${cancelled}`);
    let threw = false; try { res.value(); } catch { threw = true; } seen.push(`reading value() in the error state throws: ${threw}`);
    console.log('HTTPRES\n  ' + seen.join('\n  '));
    expect(cancelled).toBe(true);
  });
  it('a zoneless app re-renders when a signal read by the template changes', async () => {
    @Component({ selector: 'x-c', template: '<p>{{ n() }}</p>', changeDetection: ChangeDetectionStrategy.OnPush })
    class C { n = signal(0); }
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const f = TestBed.createComponent(C); await f.whenStable();
    const before = f.nativeElement.textContent; f.componentInstance.n.set(5); await f.whenStable();
    console.log('ZONELESS', `before=${before} after=${f.nativeElement.textContent} | zone.js loaded: ${typeof (globalThis as any).Zone !== 'undefined'}`);
    expect(f.nativeElement.textContent).toBe('5');
  });
});
