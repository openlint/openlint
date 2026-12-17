import { describe, expect, it, vi } from 'vitest';
import * as path from '@stoplight/path';
import * as fs from 'fs';
import * as os from 'os';
import { fetch } from '@openlint/openlint-runtime';
import { bundleAndLoadRuleset } from '../node';
import { builtins } from '../../plugins/builtins';

vi.unmock('fs');

// #53: every built-in alias must load without relying on hoisted ruleset packages.
describe('built-in ruleset aliases', () => {
  it.each([
    'openlint:openapi',
    'openlint:asyncapi',
    'openlint:arazzo',
    'spectral:oas',
    'spectral:asyncapi',
    'spectral:arazzo',
  ])('loads extends: %s', async alias => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'openlint-53-'));
    const file = path.join(dir, '.spectral.yaml');
    fs.writeFileSync(file, `extends: ["${alias}"]\n`);
    const ruleset = await bundleAndLoadRuleset(file, { fs, fetch });
    expect(Object.keys(ruleset.rules).length).toBeGreaterThan(0);
  });
});

// Loading above can pass on hoisting alone, so check the plugin serves each package itself.
describe('builtins plugin', () => {
  it.each([
    '@openlint/ruleset-openapi',
    '@openlint/ruleset-asyncapi',
    '@openlint/ruleset-arazzo',
    '@openlint/ruleset-spectral-oas',
    '@openlint/ruleset-spectral-asyncapi',
    '@openlint/ruleset-spectral-arazzo',
  ])('serves %s', id => {
    const plugin = builtins();
    const resolveId = plugin.resolveId as (id: string) => string | null;
    const load = plugin.load as (id: string) => string | undefined;
    expect(resolveId(id)).toBe(id);
    expect(load(id)).toMatch(/^export const \w+ = globalThis\[/m);
  });
});
