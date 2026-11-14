import test from 'node:test';
import assert from 'node:assert/strict';
import { attachCatalogEvents } from '../catalogEvents.js';

class FakeSource {
  static instances = [];
  constructor(url) { this.url = url; this.handlers = {}; this.closed = false; FakeSource.instances.push(this); }
  addEventListener(name, callback) { this.handlers[name] = callback; }
  emit(name, data = '{}', lastEventId = '') { this.handlers[name]?.({ data, lastEventId }); }
  close() { this.closed = true; }
}

test('admin subscribes without bearer credentials and refreshes on safe public invalidation only', () => {
  FakeSource.instances = [];
  const listeners = new Map();
  const windowRef = { navigator: { onLine: true }, addEventListener: (name, cb) => listeners.set(`w:${name}`, cb), removeEventListener: (name) => listeners.delete(`w:${name}`) };
  const documentRef = { visibilityState: 'visible', addEventListener: (name, cb) => listeners.set(`d:${name}`, cb), removeEventListener: (name) => listeners.delete(`d:${name}`) };
  let count = 0;
  const dispose = attachCatalogEvents({ api: 'https://api.example/', onChange: () => count++, EventSourceImpl: FakeSource, windowRef, documentRef });
  const source = FakeSource.instances[0];
  assert.equal(source.url, 'https://api.example/events/catalog');
  source.emit('catalog.resync');
  source.emit('catalog.changed', JSON.stringify({ resources: ['products'] }), 'instance:1');
  source.emit('catalog.changed', JSON.stringify({ resources: ['products'] }), 'instance:1');
  source.emit('catalog.changed', JSON.stringify({ resources: ['orders'] }));
  assert.equal(count, 2);
  dispose();
  assert.equal(source.closed, true);
  assert.equal(listeners.size, 0);
});

test('admin closes failed connections and reconnects with backoff', () => {
  FakeSource.instances = [];
  const timers = [];
  const windowRef = { navigator: { onLine: true }, addEventListener() {}, removeEventListener() {}, setTimeout: (callback, delay) => { timers.push({ callback, delay }); return timers.length; }, clearTimeout: () => {} };
  const documentRef = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
  const dispose = attachCatalogEvents({ api: 'https://api.example', onChange() {}, EventSourceImpl: FakeSource, windowRef, documentRef });
  FakeSource.instances[0].onerror();
  assert.equal(FakeSource.instances[0].closed, true);
  assert.equal(timers[0].delay, 2000);
  timers[0].callback();
  assert.equal(FakeSource.instances.length, 2);
  dispose();
});
