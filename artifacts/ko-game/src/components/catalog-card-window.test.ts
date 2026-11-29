import { test } from 'node:test';
import assert from 'node:assert/strict';
import { observeCatalogCard } from './catalog-card-window';

test('catalog cards share one observer, ignore released targets and release the observer when unused', () => {
  const original = globalThis.IntersectionObserver;
  const callbacks: IntersectionObserverCallback[] = [];
  let instances = 0, releases = 0;
  class Observer {
    constructor(callback: IntersectionObserverCallback) { callbacks.push(callback); instances++; }
    observe() {} unobserve() {} disconnect() { releases++; }
  }
  globalThis.IntersectionObserver = Observer as unknown as typeof IntersectionObserver;
  const a = {} as Element, b = {} as Element, values: string[] = [];
  try {
    const stopA = observeCatalogCard(a, visible => values.push('a:' + visible));
    const stopB = observeCatalogCard(b, visible => values.push('b:' + visible));
    assert.equal(instances, 1);
    const send = (target: Element, isIntersecting: boolean) => callbacks[0]([{target, isIntersecting}] as IntersectionObserverEntry[], {} as IntersectionObserver);
    send(a, true); send(b, false); stopA(); send(a, false); send(b, true);
    assert.deepEqual(values, ['a:true','b:false','b:true']);
    assert.equal(releases, 0); stopB(); assert.equal(releases, 1);
    const stopC = observeCatalogCard(a, () => {}); assert.equal(instances, 2); stopC(); assert.equal(releases, 2);
  } finally { globalThis.IntersectionObserver = original; }
});

test('browsers without IntersectionObserver render every card rather than hiding the catalog', () => {
  const original = globalThis.IntersectionObserver;
  globalThis.IntersectionObserver = undefined as unknown as typeof IntersectionObserver;
  try {
    let visible = false;
    const stop = observeCatalogCard({} as Element, value => { visible = value; });
    assert.equal(visible, true); stop();
  } finally { globalThis.IntersectionObserver = original; }
});
