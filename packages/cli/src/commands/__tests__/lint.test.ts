import { beforeEach, describe, expect, it, vi } from 'vitest';
import yargs from 'yargs';
import { DiagnosticSeverity } from '@stoplight/types';
import { IRuleResult, Ruleset } from '@openlint/openlint-core';
import * as process from 'process';

import { lint } from '../../services/linter';
import { formatOutput, writeOutput } from '../../services/output';
import lintCommand from '../lint';
import chalk from 'chalk';

vi.mock('node:process');
vi.mock('../../services/output');
vi.mock('../../services/linter');

function run(command: string) {
  const parser = yargs().command(lintCommand).help();
  return new Promise((resolve, reject) => {
    parser.parse(command, (err: Error, argv: unknown, output: string) => {
      if (err) {
        reject(`${err.message}\n${output}`);
      } else {
        resolve(output);
      }
    });
  });
}

describe('lint', () => {
  const results: IRuleResult[] = [
    {
      code: 'parser',
      message: 'Duplicate key: foo',
      path: ['foo'],
      range: {
        end: {
          character: 17,
          line: 0,
        },
        start: {
          character: 12,
          line: 0,
        },
      },
      severity: DiagnosticSeverity.Error,
    },
  ];

  beforeEach(() => {
    vi.mocked(lint).mockResolvedValue({ results: results, resolvedRuleset: {} as Ruleset });
    vi.mocked(formatOutput).mockReturnValue('<formatted output>');
    vi.mocked(writeOutput).mockResolvedValue(undefined);
  });

  it('shows help when no document and no STDIN are present', () => {
    return expect(run('lint')).rejects.toContain('documents  Location of JSON/YAML documents');
  });

  describe('when STDIN is present', () => {
    beforeEach(() => {
      vi.spyOn(process.stdin, 'isTTY', 'get').mockReturnValue(false);
    });

    it('does not show help when documents are missing', async () => {
      const output = await run('lint');
      expect(output).not.toContain('documents  Location of JSON/YAML documents');
    });

    it('calls with lint with STDIN file descriptor', async () => {
      await run('lint');
      expect(lint).toHaveBeenCalledWith([0], {
        encoding: 'utf8',
        format: ['stylish'],
        output: { stylish: '<stdout>' },
        ignoreUnknownFormat: false,
        failOnUnmatchedGlobs: false,
        showDocumentationUrl: false,
      });
    });
  });

  it('calls lint with document and default options', async () => {
    const doc = './__fixtures__/empty-oas2-document.json';
    await run(`lint ${doc}`);
    expect(lint).toHaveBeenCalledWith([doc], {
      encoding: 'utf8',
      format: ['stylish'],
      output: { stylish: '<stdout>' },
      ignoreUnknownFormat: false,
      failOnUnmatchedGlobs: false,
      showDocumentationUrl: false,
    });
  });

  it('calls lint with document and custom encoding', async () => {
    const doc = './__fixtures__/empty-oas2-document.json';
    await run(`lint --encoding ascii ${doc}`);
    expect(lint).toHaveBeenCalledWith([doc], {
      encoding: 'ascii',
      format: ['stylish'],
      output: { stylish: '<stdout>' },
      ignoreUnknownFormat: false,
      failOnUnmatchedGlobs: false,
      showDocumentationUrl: false,
    });
  });

  it('calls lint with document and custom encoding and format', async () => {
    const doc = './__fixtures__/empty-oas2-document.json';
    await run(`lint -f json --encoding ascii ${doc}`);
    expect(lint).toHaveBeenCalledWith([doc], {
      encoding: 'ascii',
      format: ['json'],
      output: { json: '<stdout>' },
      ignoreUnknownFormat: false,
      failOnUnmatchedGlobs: false,
      showDocumentationUrl: false,
    });
  });

  it('calls lint with document and custom ruleset', async () => {
    const doc = './__fixtures__/empty-oas2-document.json';
    const ruleset = 'custom-ruleset.json';
    await run(`lint -r ${ruleset} ${doc}`);
    expect(lint).toHaveBeenCalledWith(
      [doc],
      expect.objectContaining({
        ruleset,
      }),
    );
  });

  it('calls lint with document and multiple custom rulesets', async () => {
    const doc = './__fixtures__/empty-oas2-document.json';
    const ruleset = 'custom-ruleset.json';
    const ruleset2 = 'custom-ruleset-2.json';
    await run(`lint --r ${ruleset} -r ${ruleset2} ${doc}`);
    expect(lint).toHaveBeenCalledWith(
      [doc],
      expect.objectContaining({
        ruleset: [ruleset, ruleset2],
      }),
    );
  });

  it.each(['json', 'stylish'])('calls formatOutput with %s format', async format => {
    await run(`lint -f ${format} ./__fixtures__/empty-oas2-document.json`);
    expect(formatOutput).toHaveBeenCalledWith(
      results,
      format,
      { failSeverity: DiagnosticSeverity.Error },
      expect.anything(),
    );
  });

  it('writes formatted output to a file', async () => {
    await run(`lint -o foo.json ./__fixtures__/empty-oas2-document.json`);
    expect(writeOutput).toHaveBeenCalledWith('<formatted output>', 'foo.json');
  });

  it('writes formatted output to multiple files when using format and output flags', async () => {
    await run(
      `lint --format html --format json --output.json foo.json --output.html foo.html ./__fixtures__/empty-oas2-document.json`,
    );
    expect(writeOutput).toHaveBeenCalledTimes(2);
    expect(writeOutput).nthCalledWith(1, '<formatted output>', 'foo.html');
    expect(writeOutput).nthCalledWith(2, '<formatted output>', 'foo.json');
  });

  it('writes formatted output to multiple files and stdout when using format and output flags', async () => {
    await run(`lint --format html --format json --output.json foo.json ./__fixtures__/empty-oas2-document.json`);
    expect(writeOutput).toHaveBeenCalledTimes(2);
    expect(writeOutput).nthCalledWith(1, '<formatted output>', '<stdout>');
    expect(writeOutput).nthCalledWith(2, '<formatted output>', 'foo.json');
  });

  it('passes ignore-unknown-format to lint', async () => {
    await run('lint --ignore-unknown-format ./__fixtures__/empty-oas2-document.json');
    expect(lint).toHaveBeenCalledWith([expect.any(String)], {
      encoding: 'utf8',
      format: ['stylish'],
      output: { stylish: '<stdout>' },
      ignoreUnknownFormat: true,
      failOnUnmatchedGlobs: false,
      showDocumentationUrl: false,
    });
  });

  it('passes fail-on-unmatched-globs to lint', async () => {
    await run('lint --fail-on-unmatched-globs ./__fixtures__/empty-oas2-document.json');
    expect(lint).toHaveBeenCalledWith([expect.any(String)], {
      encoding: 'utf8',
      format: ['stylish'],
      output: { stylish: '<stdout>' },
      ignoreUnknownFormat: false,
      failOnUnmatchedGlobs: true,
      showDocumentationUrl: false,
    });
  });

  it('shows help if unknown format is passed', () => {
    return expect(run('lint -f foo ./__fixtures__/empty-oas2-document.json')).rejects.toContain(
      'documents  Location of JSON/YAML documents. Can be either a file, a glob or',
    );
  });

  it('prints error message upon exception', async () => {
    const error = new Error('Failure');
    vi.mocked(lint).mockRejectedValueOnce(error);
    await run(`lint ./__fixtures__/empty-oas2-document.json`);
    expect(process.stderr.write).nthCalledWith(1, chalk.red('Error running OpenLint!\n'));
    expect(process.stderr.write).nthCalledWith(2, chalk.red('Use --verbose flag to print the error stack.\n'));
    expect(process.stderr.write).nthCalledWith(3, `Error #1: ${chalk.red('Failure')}\n`);
  });

  it('prints each error separately', async () => {
    vi.mocked(lint).mockRejectedValueOnce(
      new AggregateError([
        new Error('some unhandled exception'),
        new TypeError('another one'),
        new Error('some error with cause', { cause: 'original exception' }),
      ]),
    );
    await run(`lint ./__fixtures__/empty-oas2-document.json`);
    expect(process.stderr.write).nthCalledWith(3, `Error #1: ${chalk.red('some unhandled exception')}\n`);
    expect(process.stderr.write).nthCalledWith(4, `Error #2: ${chalk.red('another one')}\n`);
    expect(process.stderr.write).nthCalledWith(5, `Error #3: ${chalk.red('original exception')}\n`);
  });

  it('prefixes ruleset errors that carry source and range with file:line:col', async () => {
    const errorWithLocation = Object.assign(new Error('invalid severity'), {
      source: '/tmp/ruleset.yaml',
      range: { start: { line: 7, character: 14 }, end: { line: 7, character: 22 } },
    });
    const errorWithSourceOnly = Object.assign(new Error('missing rule'), {
      source: '/tmp/ruleset.yaml',
    });
    vi.mocked(lint).mockRejectedValueOnce(new AggregateError([errorWithLocation, errorWithSourceOnly]));

    await run(`lint ./__fixtures__/empty-oas2-document.json`);

    expect(process.stderr.write).nthCalledWith(
      3,
      `Error #1: /tmp/ruleset.yaml:8:15 — ${chalk.red('invalid severity')}\n`,
    );
    expect(process.stderr.write).nthCalledWith(4, `Error #2: /tmp/ruleset.yaml — ${chalk.red('missing rule')}\n`);
  });

  it('given verbose flag, prints each error together with their stacks', async () => {
    vi.mocked(lint).mockRejectedValueOnce(
      new AggregateError([
        new Error('some unhandled exception'),
        new TypeError('another one'),
        new Error('some error with cause', { cause: 'original exception' }),
      ]),
    );

    await run(`lint --verbose ./__fixtures__/empty-oas2-document.json`);

    expect(process.stderr.write).nthCalledWith(2, `Error #1: ${chalk.red('some unhandled exception')}\n`);
    expect(process.stderr.write).nthCalledWith(
      3,
      expect.stringContaining(`packages/cli/src/commands/__tests__/lint.test.ts`),
    );

    expect(process.stderr.write).nthCalledWith(4, `Error #2: ${chalk.red('another one')}\n`);
    expect(process.stderr.write).nthCalledWith(
      5,
      expect.stringContaining(`packages/cli/src/commands/__tests__/lint.test.ts`),
    );

    expect(process.stderr.write).nthCalledWith(6, `Error #3: ${chalk.red('original exception')}\n`);
  });

  describe('when there are no results', () => {
    const doc = './__fixtures__/empty-oas2-document.json';
    const notice = "No results with a severity of 'error' found!\n";

    beforeEach(() => {
      vi.mocked(lint).mockResolvedValue({ results: [], resolvedRuleset: {} as Ruleset });
      vi.mocked(process.stdout.write).mockClear();
    });

    it.each(['stylish', 'pretty', 'text', 'teamcity', 'github-actions'])(
      'prints a notice to stdout after %s output',
      async format => {
        await run(`lint -f ${format} ${doc}`);
        expect(process.stdout.write).toHaveBeenCalledWith(notice);
      },
    );

    it.each(['json', 'sarif', 'junit', 'html', 'code-climate', 'gitlab', 'markdown'])(
      'does not append a notice to %s written to stdout (#37)',
      async format => {
        await run(`lint -f ${format} ${doc}`);
        expect(writeOutput).toHaveBeenCalledWith('<formatted output>', '<stdout>');
        expect(process.stdout.write).not.toHaveBeenCalled();
      },
    );

    it('does not print a notice when a document format shares stdout with a file output', async () => {
      await run(`lint -f json -f stylish --output.stylish results.txt ${doc}`);
      expect(writeOutput).toHaveBeenCalledWith('<formatted output>', '<stdout>');
      expect(process.stdout.write).not.toHaveBeenCalled();
    });

    it('prints a notice to stdout when the document format is written to a file', async () => {
      await run(`lint -f json -o results.json ${doc}`);
      expect(process.stdout.write).toHaveBeenCalledWith(notice);
    });

    it('prints a notice to stdout when stylish goes to stdout and the document format to a file', async () => {
      await run(`lint -f stylish -f json --output.json results.json ${doc}`);
      expect(process.stdout.write).toHaveBeenCalledWith(notice);
    });

    it('does not print a notice with --quiet', async () => {
      await run(`lint --quiet ${doc}`);
      expect(process.stdout.write).not.toHaveBeenCalled();
    });
  });

  it('writes output for dashed formats via --output.<format> (#2926)', async () => {
    await run(
      `lint --format github-actions --format code-climate --output.github-actions ga.txt --output.code-climate cc.json ./__fixtures__/empty-oas2-document.json`,
    );
    expect(writeOutput).toHaveBeenCalledTimes(2);
    expect(writeOutput).toHaveBeenCalledWith('<formatted output>', 'ga.txt');
    expect(writeOutput).toHaveBeenCalledWith('<formatted output>', 'cc.json');
  });
});
