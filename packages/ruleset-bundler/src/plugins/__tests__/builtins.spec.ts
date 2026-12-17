import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'fs';
import { serveAssets } from '@openlint/openlint-test-utils';
import * as runtime from '@openlint/openlint-runtime';
import * as functions from '@openlint/openlint-functions';

const getBuiltins = (): Record<string, Record<string, unknown>> =>
  (globalThis as Record<symbol, Record<string, Record<string, unknown>>>)[Symbol.for('@openlint-openlint/builtins')];

function parseBundle(code: string): { declarations: string[]; body: string } {
  const lines = code.split('\n');
  const declarations: string[] = [];
  const bodyLines: string[] = [];
  for (const line of lines) {
    if (/^const [\w$]+ = globalThis\[/.test(line)) {
      declarations.push(line);
    } else {
      bodyLines.push(line);
    }
  }
  return { declarations: declarations.sort(), body: bodyLines.join('\n') };
}

import { BundleOptions, bundleRuleset } from '../../index';
import type { IO } from '../../types';
import { virtualFs } from '../virtualFs';
import { builtins } from '../builtins';

describe('Builtins Plugin', () => {
  let io: IO;

  beforeEach(() => {
    io = {
      fs,
      fetch: runtime.fetch,
    };

    vi.spyOn(Math, 'random')
      .mockReturnValueOnce(0.8229275205939697)
      .mockReturnValueOnce(0.7505242801973444)
      .mockReturnValueOnce(0.5647855410879519);
  });

  // #53: the six ruleset packages each have a named export and a `default` export.
  it.each([
    ['@openlint/ruleset-openapi', 'oas'],
    ['@openlint/ruleset-asyncapi', 'asyncapi'],
    ['@openlint/ruleset-arazzo', 'arazzo'],
    ['@openlint/ruleset-spectral-oas', 'oas'],
    ['@openlint/ruleset-spectral-asyncapi', 'asyncapi'],
    ['@openlint/ruleset-spectral-arazzo', 'arazzo'],
  ])('bundles %s, named and default exports', async (id, member) => {
    serveAssets({
      '/tmp/input.js': `import ruleset, { ${member} } from '${id}';

export default {
  extends: [ruleset, ${member}],
};`,
    });

    const code = await bundleRuleset('/tmp/input.js', {
      format: 'esm',
      target: 'runtime',
      plugins: [builtins(), virtualFs(io)],
    });

    expect(code).toContain(`['${id}']['default']`);
    expect(code).toContain(`['${id}']['${member}']`);
  });

  describe.each<BundleOptions['target']>(['browser', 'node', 'runtime'])('given %s target', target => {
    it('should inline builtin packages & expose them to the runtime', async () => {
      serveAssets({
        '/tmp/input.js': `import { schema } from '@openlint/openlint-functions';
import { oas } from '@openlint/openlint-rulesets';

export default {
  extends: [oas],
  rules: {
    'my-rule': {
      given: '$',
      then: {
        function: schema,
        functionOptions: {
          schema: {
            type: 'object',
          },
        },
      },
    },
  },
};`,
      });

      const code = await bundleRuleset('/tmp/input.js', {
        format: 'esm',
        target,
        plugins: [builtins(), virtualFs(io)],
      });

      const { declarations, body } = parseBundle(code);
      expect(declarations).toEqual(
        [
          "const alphabetical = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-functions']['alphabetical'];",
          "const arazzo = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-rulesets']['arazzo'];",
          "const asyncapi = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-rulesets']['asyncapi'];",
          "const casing = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-functions']['casing'];",
          "const defined = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-functions']['defined'];",
          "const enumeration = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-functions']['enumeration'];",
          "const falsy = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-functions']['falsy'];",
          "const length = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-functions']['length'];",
          "const oas = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-rulesets']['oas'];",
          "const or = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-functions']['or'];",
          "const pattern = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-functions']['pattern'];",
          "const schema = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-functions']['schema'];",
          "const truthy = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-functions']['truthy'];",
          "const undefined$1 = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-functions']['undefined'];",
          "const unreferencedReusableObject = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-functions']['unreferencedReusableObject'];",
          "const xor = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-functions']['xor'];",
        ].sort(),
      );
      expect(body).toEqual(`

var input = {
  extends: [oas],
  rules: {
    'my-rule': {
      given: '$',
      then: {
        function: schema,
        functionOptions: {
          schema: {
            type: 'object',
          },
        },
      },
    },
  },
};

export { input as default };
`);

      expect(getBuiltins()['822928']['@openlint/openlint-functions']).toStrictEqual(functions);
    });

    it('should support overrides', async () => {
      serveAssets({
        '/tmp/input.js': `import { readFile } from '@openlint/openlint-runtime';

readFile();`,
      });

      function readFile(): void {}

      const code = await bundleRuleset('/tmp/input.js', {
        format: 'esm',
        target,
        plugins: [
          builtins({
            '@openlint/openlint-runtime': {
              readFile,
            },
          }),
          virtualFs(io),
        ],
      });

      const { declarations, body } = parseBundle(code);
      expect(declarations).toEqual(
        [
          "const DEFAULT_REQUEST_OPTIONS = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-runtime']['DEFAULT_REQUEST_OPTIONS'];",
          "const PrintStyle = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-runtime']['PrintStyle'];",
          "const decodeSegmentFragment = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-runtime']['decodeSegmentFragment'];",
          "const fetch = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-runtime']['fetch'];",
          "const getClosestJsonPath = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-runtime']['getClosestJsonPath'];",
          "const getEndRef = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-runtime']['getEndRef'];",
          "const isAbsoluteRef = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-runtime']['isAbsoluteRef'];",
          "const printError = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-runtime']['printError'];",
          "const printPath = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-runtime']['printPath'];",
          "const printValue = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-runtime']['printValue'];",
          "const readFile = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-runtime']['readFile'];",
          "const readParsable = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-runtime']['readParsable'];",
          "const safePointerToPath = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-runtime']['safePointerToPath'];",
          "const startsWithProtocol = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-runtime']['startsWithProtocol'];",
          "const traverseObjUntilRef = globalThis[Symbol.for('@openlint-openlint/builtins')]['822928']['@openlint/openlint-runtime']['traverseObjUntilRef'];",
        ].sort(),
      );
      expect(body).toBe('\nreadFile();\n');

      expect(getBuiltins()['822928']['@openlint/openlint-runtime']).toStrictEqual({
        ...runtime,
        readFile,
      });
    });

    it('should isolate each instance', async () => {
      serveAssets({
        '/tmp/input.js': `import { readFile } from '@openlint/openlint-runtime';

readFile();`,
      });

      function readFile(): void {}

      function readFile2(): void {}

      await bundleRuleset('/tmp/input.js', {
        format: 'esm',
        target,
        plugins: [
          builtins({
            '@openlint/openlint-runtime': {
              readFile,
            },
          }),
          builtins({
            '@openlint/openlint-runtime': {
              readFile: readFile2,
            },
          }),
          virtualFs(io),
        ],
      });

      expect(getBuiltins()['822928']['@openlint/openlint-runtime']).toStrictEqual({
        ...runtime,
        readFile,
      });

      expect(getBuiltins()['750524']['@openlint/openlint-runtime']).toStrictEqual({
        ...runtime,
        readFile: readFile2,
      });
    });
  });
});
