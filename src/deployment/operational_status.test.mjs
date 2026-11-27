import test from 'node:test';
import assert from 'node:assert/strict';
import { storeConnectionStatus } from '../operationalStatus.js';

test('admin connection status uses clear, state-accurate operator language', () => {
  assert.deepEqual(storeConnectionStatus('online'), {
    label: 'Store and database connected', tone: 'online',
  });
  assert.deepEqual(storeConnectionStatus('warning'), {
    label: 'Store service available; database unavailable', tone: 'warning',
  });
  assert.deepEqual(storeConnectionStatus('offline'), {
    label: 'Store connection unavailable', tone: 'offline',
  });
  assert.deepEqual(storeConnectionStatus('checking'), {
    label: 'Checking store connection', tone: 'checking',
  });
});
