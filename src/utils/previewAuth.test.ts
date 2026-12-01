import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveLocalPreviewMode,
  shouldResetLocalPreviewStorage,
} from './previewAuth';

test('resolveLocalPreviewMode enables dashboard, onboarding, and tabsetup on localhost or dev', () => {
  assert.equal(
    resolveLocalPreviewMode({ search: '?autostart=1', hostname: 'localhost', isDev: false }),
    'dashboard'
  );
  assert.equal(
    resolveLocalPreviewMode({ search: '?autostart=preview', hostname: '127.0.0.1', isDev: false }),
    'dashboard'
  );
  assert.equal(
    resolveLocalPreviewMode({ search: '?autostart=onboarding', hostname: 'localhost', isDev: true }),
    'onboarding'
  );
  assert.equal(
    resolveLocalPreviewMode({ search: '?autostart=tabsetup', hostname: 'ais-dev.example.run.app', isDev: true }),
    'tabsetup'
  );
  assert.equal(
    resolveLocalPreviewMode({ search: '', hostname: 'localhost', isDev: true }),
    'none'
  );
});

test('resolveLocalPreviewMode strictly disables preview mode on non-local production hosts', () => {
  assert.equal(
    resolveLocalPreviewMode({ search: '?autostart=1', hostname: 'winterarc.app', isDev: false }),
    'none'
  );
  assert.equal(
    resolveLocalPreviewMode({
      search: '?autostart=tabsetup',
      hostname: 'ais-pre-example.asia-east1.run.app',
      isDev: false,
    }),
    'none'
  );
  assert.equal(
    resolveLocalPreviewMode({
      search: '?autostart=onboarding',
      hostname: 'evil-localhost.com',
      isDev: false,
    }),
    'none'
  );
});

test('shouldResetLocalPreviewStorage detects fresh=1 query parameter', () => {
  assert.equal(shouldResetLocalPreviewStorage('?autostart=1&fresh=1'), true);
  assert.equal(shouldResetLocalPreviewStorage('?autostart=1'), false);
});
