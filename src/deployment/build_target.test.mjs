import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildAdmin } from './build.mjs';
import { applyAdminStagingNoIndex, resolveAdminBuildTarget, validateAdminArtifact } from './build_target.mjs';

const staging = {
  YOMART_BUILD_ENV: 'staging',
  VITE_API_BASE_URL: 'https://api.stage.yomart.test',
  VITE_EXPECTED_SITE_ORIGIN: 'https://admin.stage.yomart.test',
  YOMART_EXPECTED_API_ORIGIN: 'https://api.stage.yomart.test/',
  YOMART_PRODUCTION_API_ORIGINS: 'https://yonasmarketplace-backend.onrender.com,https://ecommerce-backend-api-jet.vercel.app',
  YOMART_PRODUCTION_SITE_ORIGINS: 'https://admin.prod.yomart.test,https://shop.prod.yomart.test',
};

test('admin staging build uses only its explicit staging API origin', () => {
  assert.deepEqual(resolveAdminBuildTarget(staging), {
    buildEnv: 'staging',
    apiOrigin: 'https://api.stage.yomart.test',
    siteOrigin: 'https://admin.stage.yomart.test',
  });
});

test('staging accepts an explicitly empty production API denylist when none exists', () => {
  const target = resolveAdminBuildTarget({ ...staging, YOMART_PRODUCTION_API_ORIGINS: '' });
  assert.equal(target.apiOrigin, 'https://api.stage.yomart.test');
  assert.throws(() => resolveAdminBuildTarget({ ...staging, YOMART_PRODUCTION_API_ORIGINS: undefined }), /YOMART_PRODUCTION_API_ORIGINS is required/);
  assert.equal(resolveAdminBuildTarget({
    ...staging,
    YOMART_PRODUCTION_API_ORIGINS: undefined,
    YOMART_NO_PRODUCTION_API: 'true',
  }).apiOrigin, 'https://api.stage.yomart.test');
  assert.throws(() => resolveAdminBuildTarget({
    ...staging,
    YOMART_NO_PRODUCTION_API: 'true',
    YOMART_PRODUCTION_API_ORIGINS: 'https://api.prod.yomart.test',
  }), /cannot be combined/);
  assert.throws(() => resolveAdminBuildTarget({ ...staging, YOMART_NO_PRODUCTION_API: 'yes' }), /must be true or false/);
});

test('staging accepts valid non-empty production API origins but rejects overlap', () => {
  assert.equal(resolveAdminBuildTarget(staging).apiOrigin, 'https://api.stage.yomart.test');
  assert.throws(() => resolveAdminBuildTarget({
    ...staging,
    YOMART_PRODUCTION_API_ORIGINS: 'https://api.stage.yomart.test',
  }), /production API origin cannot be used/);
  assert.throws(() => resolveAdminBuildTarget({
    ...staging,
    VITE_API_BASE_URL: 'https://yomart-api.onrender.com',
    YOMART_EXPECTED_API_ORIGIN: 'https://yomart-api.onrender.com',
    YOMART_PRODUCTION_API_ORIGINS: 'https://yomart-api.onrender.com',
  }), /production API origin cannot be used/);
});

test('staging allows an empty or unset production-site denylist and validates supplied origins', () => {
  const currentStaging = {
    ...staging,
    VITE_API_BASE_URL: 'https://yomart-api.onrender.com',
    YOMART_EXPECTED_API_ORIGIN: 'https://yomart-api.onrender.com',
    VITE_EXPECTED_SITE_ORIGIN: 'https://yomart-admin.onrender.com',
    YOMART_PRODUCTION_API_ORIGINS: '',
    YOMART_NO_PRODUCTION_API: 'true',
    YOMART_PRODUCTION_SITE_ORIGINS: '',
  };
  assert.equal(resolveAdminBuildTarget(currentStaging).siteOrigin, 'https://yomart-admin.onrender.com');
  assert.equal(resolveAdminBuildTarget({ ...currentStaging, YOMART_PRODUCTION_SITE_ORIGINS: undefined }).siteOrigin, 'https://yomart-admin.onrender.com');
  assert.equal(resolveAdminBuildTarget({
    ...currentStaging,
    YOMART_PRODUCTION_SITE_ORIGINS: 'https://admin.prod.yomart.test,https://shop.prod.yomart.test',
  }).siteOrigin, 'https://yomart-admin.onrender.com');
  assert.throws(() => resolveAdminBuildTarget({
    ...currentStaging,
    YOMART_PRODUCTION_SITE_ORIGINS: 'https://yomart-admin.onrender.com',
  }), /production site origin cannot be used/);
  for (const malformed of [
    'http://admin.prod.test',
    'https://user:pass@admin.prod.test',
    'https://admin.prod.test/path',
    'https://admin.prod.test?preview=1',
    'https://admin.prod.test#fragment',
    'https://*.prod.test',
    'https://admin.prod.test,,https://shop.prod.test',
  ]) {
    assert.throws(() => resolveAdminBuildTarget({ ...currentStaging, YOMART_PRODUCTION_SITE_ORIGINS: malformed }));
  }
});

test('admin release build requires explicit target and matching expected origin', () => {
  assert.throws(() => resolveAdminBuildTarget({}), /YOMART_BUILD_ENV must be/);
  assert.throws(() => resolveAdminBuildTarget({ ...staging, VITE_API_BASE_URL: '' }), /VITE_API_BASE_URL is required/);
  assert.throws(() => resolveAdminBuildTarget({ ...staging, YOMART_EXPECTED_API_ORIGIN: '' }), /YOMART_EXPECTED_API_ORIGIN is required/);
  assert.throws(() => resolveAdminBuildTarget({ ...staging, VITE_EXPECTED_SITE_ORIGIN: '' }), /VITE_EXPECTED_SITE_ORIGIN is required/);
  assert.throws(() => resolveAdminBuildTarget({ ...staging, VITE_API_BASE_URL: 'https://other.stage.yomart.test' }), /must match/);
});

test('staging admin rejects local, placeholder and known production endpoints', () => {
  for (const origin of [
    'http://localhost:3000',
    'https://REPLACE-WITH-YOUR-API-DOMAIN',
    'https://api.yomart.example',
    'https://yonasmarketplace-backend.onrender.com',
  ]) {
    assert.throws(() => resolveAdminBuildTarget({
      ...staging,
      VITE_API_BASE_URL: origin,
      YOMART_EXPECTED_API_ORIGIN: origin,
    }));
  }
  assert.throws(() => resolveAdminBuildTarget({ ...staging, VITE_API_BASE_URL: 'https://127.0.0.2', YOMART_EXPECTED_API_ORIGIN: 'https://127.0.0.2' }), /cannot target localhost/);
});

test('environment origin denylists are mandatory and reject malformed entries', () => {
  for (const malformed of [
    'https://prod.test/path',
    'http://prod.test',
    'https://user:pass@prod.test',
    'https://prod.test?debug=true',
    'https://prod.test#fragment',
    'https://*.prod.test',
    'https://prod.test,,https://other.prod.test',
    ',https://prod.test',
  ]) {
    assert.throws(() => resolveAdminBuildTarget({ ...staging, YOMART_PRODUCTION_API_ORIGINS: malformed }));
  }
  assert.throws(() => resolveAdminBuildTarget({ ...staging, YOMART_PRODUCTION_API_ORIGINS: 'https://prod.test/path' }), /without credentials, path/);
  assert.throws(() => resolveAdminBuildTarget({
    YOMART_BUILD_ENV: 'production',
    VITE_API_BASE_URL: 'https://api.prod.test',
    VITE_EXPECTED_SITE_ORIGIN: 'https://admin.prod.test',
    YOMART_EXPECTED_API_ORIGIN: 'https://api.prod.test',
    YOMART_STAGING_API_ORIGINS: '',
  }), /YOMART_STAGING_API_ORIGINS is required/);
  assert.throws(() => resolveAdminBuildTarget({ ...staging, VITE_EXPECTED_SITE_ORIGIN: 'https://admin.prod.yomart.test' }), /production site origin cannot be used/);
  assert.throws(() => resolveAdminBuildTarget({
    YOMART_BUILD_ENV: 'production',
    VITE_API_BASE_URL: 'https://api.prod.yomart.test',
    VITE_EXPECTED_SITE_ORIGIN: 'https://admin.stage.yomart.test',
    YOMART_EXPECTED_API_ORIGIN: 'https://api.prod.yomart.test',
    YOMART_STAGING_API_ORIGINS: 'https://api.stage.yomart.test',
    YOMART_STAGING_SITE_ORIGINS: 'https://admin.stage.yomart.test',
  }), /staging site origin cannot be used/);
});

test('production build keeps strict non-empty staging denylist and overlap protections', () => {
  const production = {
    YOMART_BUILD_ENV: 'production',
    VITE_API_BASE_URL: 'https://api.prod.yomart.test',
    VITE_EXPECTED_SITE_ORIGIN: 'https://admin.prod.yomart.test',
    YOMART_EXPECTED_API_ORIGIN: 'https://api.prod.yomart.test',
    YOMART_STAGING_API_ORIGINS: 'https://api.stage.yomart.test',
    YOMART_STAGING_SITE_ORIGINS: 'https://admin.stage.yomart.test',
  };
  assert.deepEqual(resolveAdminBuildTarget(production), {
    buildEnv: 'production',
    apiOrigin: 'https://api.prod.yomart.test',
    siteOrigin: 'https://admin.prod.yomart.test',
  });
  assert.throws(() => resolveAdminBuildTarget({ ...production, YOMART_STAGING_API_ORIGINS: '' }), /YOMART_STAGING_API_ORIGINS is required/);
  assert.throws(() => resolveAdminBuildTarget({ ...production, YOMART_STAGING_SITE_ORIGINS: '' }), /YOMART_STAGING_SITE_ORIGINS is required/);
  assert.throws(() => resolveAdminBuildTarget({ ...production, VITE_API_BASE_URL: 'https://api.stage.yomart.test', YOMART_EXPECTED_API_ORIGIN: 'https://api.stage.yomart.test' }), /staging API origin cannot be used/);
});

test('production admin permits explicitly absent staging origins only with separate assertions', () => {
  const production = {
    YOMART_BUILD_ENV: 'production',
    VITE_API_BASE_URL: 'https://yomart-api.onrender.com',
    VITE_EXPECTED_SITE_ORIGIN: 'https://yomart-admin.onrender.com',
    YOMART_EXPECTED_API_ORIGIN: 'https://yomart-api.onrender.com',
    YOMART_NO_STAGING_API: 'true',
    YOMART_NO_STAGING_SITE: 'true',
  };
  assert.equal(resolveAdminBuildTarget(production).apiOrigin, 'https://yomart-api.onrender.com');
  assert.equal(resolveAdminBuildTarget({ ...production, YOMART_STAGING_API_ORIGINS: '', YOMART_STAGING_SITE_ORIGINS: '' }).siteOrigin, 'https://yomart-admin.onrender.com');
  assert.throws(() => resolveAdminBuildTarget({ ...production, YOMART_NO_STAGING_API: undefined }), /YOMART_STAGING_API_ORIGINS is required/);
  assert.throws(() => resolveAdminBuildTarget({ ...production, YOMART_NO_STAGING_SITE: undefined }), /YOMART_STAGING_SITE_ORIGINS is required/);
  assert.throws(() => resolveAdminBuildTarget({ ...production, YOMART_STAGING_API_ORIGINS: 'https://api.stage.test' }), /cannot be combined/);
  assert.throws(() => resolveAdminBuildTarget({ ...production, YOMART_STAGING_SITE_ORIGINS: 'https://admin.stage.test' }), /cannot be combined/);
  assert.throws(() => resolveAdminBuildTarget({ ...production, YOMART_NO_STAGING_API: 'yes' }), /must be true or false/);
  assert.throws(() => resolveAdminBuildTarget({ ...production, YOMART_STAGING_API_ORIGINS: 'https://api.prod.test/path', YOMART_NO_STAGING_API: 'false' }), /without credentials, path/);
  assert.throws(() => resolveAdminBuildTarget({ ...production, YOMART_STAGING_API_ORIGINS: 'https://yomart-api.onrender.com', YOMART_NO_STAGING_API: 'false' }), /staging API origin cannot be used/);
  assert.throws(() => resolveAdminBuildTarget({ ...staging, YOMART_NO_STAGING_SITE: 'true' }), /valid only for production/);
});

test('production admin rejects an explicitly listed staging API origin', () => {
  assert.throws(() => resolveAdminBuildTarget({
    YOMART_BUILD_ENV: 'production',
    VITE_API_BASE_URL: 'https://api.stage.yomart.test',
    VITE_EXPECTED_SITE_ORIGIN: 'https://admin.prod.test',
    YOMART_EXPECTED_API_ORIGIN: 'https://api.stage.yomart.test',
    YOMART_STAGING_API_ORIGINS: 'https://api.stage.yomart.test',
    YOMART_STAGING_SITE_ORIGINS: 'https://admin.stage.yomart.test',
  }), /staging API origin cannot be used/);
});

test('admin artifact validation checks target origin and rejects accidental endpoints', async (t) => {
  const target = resolveAdminBuildTarget(staging);
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'yomart-admin-artifact-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  await fs.writeFile(path.join(directory, 'app.js'), `const api = "${target.apiOrigin}"; const site = "${target.siteOrigin}";`);
  await fs.writeFile(path.join(directory, 'index.html'), '<!doctype html><html><head><title>YoMart admin</title></head><body></body></html>');
  await applyAdminStagingNoIndex(directory, target);
  assert.deepEqual(await validateAdminArtifact(directory, target), { files: 2 });
  assert.match(await fs.readFile(path.join(directory, 'index.html'), 'utf8'), /name="robots" content="noindex,nofollow,noarchive"/);
  await fs.writeFile(path.join(directory, 'index.html'), '<html><head><meta name="robots" content="index,follow"></head></html>');
  await assert.rejects(validateAdminArtifact(directory, target), /must contain one noindex robots directive/);
  await applyAdminStagingNoIndex(directory, target);
  await fs.writeFile(path.join(directory, 'app.js'), `const api = "${target.apiOrigin}"; const site = "${target.siteOrigin}"; const accidental = "http://localhost:3000";`);
  await assert.rejects(validateAdminArtifact(directory, target), /localhost endpoint/);
  await fs.writeFile(path.join(directory, 'app.js'), `const api = "${target.apiOrigin}"; const site = "${target.siteOrigin}"; const bad = "https://REPLACE-WITH-YOUR-API-DOMAIN";`);
  await assert.rejects(validateAdminArtifact(directory, target), /placeholder endpoint/);
});

test('local admin artifacts permit only the explicitly configured loopback endpoints', async (t) => {
  const target = resolveAdminBuildTarget({
    YOMART_BUILD_ENV: 'local',
    VITE_API_BASE_URL: 'http://127.0.0.1:3000',
    VITE_EXPECTED_SITE_ORIGIN: 'http://localhost:5173',
    YOMART_EXPECTED_API_ORIGIN: 'http://127.0.0.1:3000',
    VITE_ALLOW_LOCAL_API: 'true',
  });
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'yomart-admin-local-artifact-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  await fs.writeFile(path.join(directory, 'app.js'), `const api = "${target.apiOrigin}"; const site = "${target.siteOrigin}";`);
  await fs.writeFile(path.join(directory, 'index.html'), '<!doctype html><html><head><title>YoMart admin</title></head><body></body></html>');
  assert.deepEqual(await validateAdminArtifact(directory, target), { files: 2 });

  await fs.writeFile(path.join(directory, 'app.js'), `const api = "${target.apiOrigin}"; const site = "${target.siteOrigin}"; const placeholder = "https://example.invalid";`);
  await assert.rejects(validateAdminArtifact(directory, target), /placeholder endpoint/);
});

test('failed admin preflight removes any previous output artifact', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'yomart-admin-stale-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  await fs.writeFile(path.join(directory, 'old.js'), 'old release');
  await assert.rejects(buildAdmin({}, { runVite: false, outputPath: directory }));
  await assert.rejects(fs.access(directory));
});
