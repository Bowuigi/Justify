import { drvVar, emptyConstraints, makeQuery, makeSystem } from '@justify/test-utils/builders.ts';
import { describe, expect } from 'vitest';

import { cliIt as it, enoentMessage, natQueryEqual, natSystem, runCli } from './helpers.ts';

type ValidTarget = { path: string } | { json: string };

async function resolveTarget(
  validTarget: ValidTarget,
  tempDir: { write: (name: string, content: string) => Promise<string> },
): Promise<string> {
  if ('path' in validTarget) {
    return validTarget.path;
  }
  const target = await tempDir.write('valid-target.json', validTarget.json);
  return target;
}

const twoFileCommands: ReadonlyArray<{
  format: string;
  usage: string;
  validTarget: ValidTarget;
  invalidName: string;
  invalidBody: unknown;
  expectedSemantic: string;
}> = [
  {
    format: 'query',
    usage: 'validate query <system-file> <query-file>',
    validTarget: { path: natQueryEqual },
    invalidName: 'unknown-rel.json',
    invalidBody: makeQuery({ relation: 'nonexistent' }),
    expectedSemantic: 'nonexistent',
  },
  {
    format: 'query-result',
    usage: 'validate query-result <system-file> <query-result-file>',
    validTarget: { json: JSON.stringify({ count: 0, solutions: [] }) },
    invalidName: 'bad-semantic-res.json',
    invalidBody: {
      count: 1,
      solutions: [
        {
          variables: { 'bad id!': drvVar('x', 0) },
          constraints: emptyConstraints(),
        },
      ],
    },
    expectedSemantic: 'bad id!',
  },
];

describe('CLI subcommand dispatch', () => {
  it.for([
    {
      label: 'no subcommand is given',
      args: [],
      stderr: 'No subcommand given.\nUsage: justify {validate|infer|to-tex|from-markdown} ...',
    },
    {
      label: 'an unknown subcommand is given',
      args: ['bogus'],
      stderr: "Unknown command 'bogus'.\nUsage: justify {validate|infer|to-tex|from-markdown} ...",
    },
    {
      label: 'validate has no format specifier',
      args: ['validate'],
      stderr:
        'Wrong number of arguments.\nUsage: justify validate {system|query|query-result} filenames...',
    },
    {
      label: 'validate receives an unknown format specifier',
      args: ['validate', 'bogus'],
      stderr:
        "Unknown format specifier 'bogus'.\nUsage: justify validate {system|query|query-result} filenames...",
    },
  ])('should fail with usage error when $label', async ({ args, stderr }) => {
    const run = await runCli(args);

    expect(run).toFailWithUsageError(stderr);
  });
});

describe('CLI validate system', () => {
  it('should succeed and print All good! for a valid system file', async () => {
    const run = await runCli(['validate', 'system', natSystem]);

    expect(run).toSucceedWithStdout('All good!\n');
  });

  it.for([
    { label: 'too few arguments', args: ['validate', 'system'] },
    { label: 'too many arguments', args: ['validate', 'system', natSystem, 'extra'] },
  ])('should fail with usage error when given $label', async ({ args }) => {
    const run = await runCli(args);

    expect(run).toFailWithUsageError(
      'Wrong number of arguments.\nUsage: justify validate system <file>',
    );
  });

  it('should fail with read error when the system file does not exist', async ({ tempDir }) => {
    const missing = tempDir.path('missing.json');

    const run = await runCli(['validate', 'system', missing]);

    expect(run).toFailWithExactStderr(`${enoentMessage(missing)}\n`);
  });

  it('should fail with diagnostics for invalid JSON content', async ({ tempDir }) => {
    const invalid = await tempDir.write('invalid.json', '{not json');

    const run = await runCli(['validate', 'system', invalid]);

    expect(run).toFailWithStderr(invalid);
  });

  it('should fail with semantic diagnostics for an invalid system', async ({ tempDir }) => {
    const badSystem = makeSystem({
      relations: {
        bad: {
          description: 'Uses missing sort',
          arguments: [{ id: 'x', from: 'missing_sort', tex: 'x' }],
          fixity: 'none',
          tex_parts: [],
          rules: [],
        },
      },
    });
    const invalid = await tempDir.write('bad-system.json', JSON.stringify(badSystem));

    const run = await runCli(['validate', 'system', invalid]);

    expect(run).toFailWithStderr('missing_sort');
  });
});

describe.each(twoFileCommands)('CLI validate $format inputs', ({ format, usage, validTarget }) => {
  it('should succeed and print All good! for valid inputs', async ({ tempDir }) => {
    const target = await resolveTarget(validTarget, tempDir);

    const run = await runCli(['validate', format, natSystem, target]);

    expect(run).toSucceedWithStdout('All good!\n');
  });

  it.for([
    { label: 'too few arguments', extra: [] },
    { label: 'too many arguments', extra: ['target.json', 'extra.json'] },
  ])('should fail with usage error when given $label', async ({ extra }) => {
    const run = await runCli(['validate', format, natSystem, ...extra]);

    expect(run).toFailWithUsageError(`Wrong number of arguments.\nUsage: justify ${usage}`);
  });

  it('should fail when the system file cannot be read', async ({ tempDir }) => {
    const missing = tempDir.path('missing-system.json');
    const target = await resolveTarget(validTarget, tempDir);

    const run = await runCli(['validate', format, missing, target]);

    expect(run).toFailWithExactStderr(`${enoentMessage(missing)}\n`);
  });

  it('should fail when the target file cannot be read', async ({ tempDir }) => {
    const missing = tempDir.path('missing-target.json');

    const run = await runCli(['validate', format, natSystem, missing]);

    expect(run).toFailWithExactStderr(`${enoentMessage(missing)}\n`);
  });

  it('should fail and report both files when neither can be read', async ({ tempDir }) => {
    const missingSys = tempDir.path('missing-system.json');
    const missingTarget = tempDir.path('missing-target.json');

    const run = await runCli(['validate', format, missingSys, missingTarget]);

    expect(run).toFailWithExactStderr(
      `${enoentMessage(missingSys)}\n${enoentMessage(missingTarget)}\n`,
    );
  });
});

describe.each(twoFileCommands)(
  'CLI validate $format diagnostics',
  ({ format, validTarget, invalidName, invalidBody, expectedSemantic }) => {
    it('should report parse diagnostics for invalid system only', async ({ tempDir }) => {
      const badSystem = await tempDir.write('bad-sys.json', '{');
      const goodTarget = await resolveTarget(validTarget, tempDir);

      const run = await runCli(['validate', format, badSystem, goodTarget]);

      expect(run).toFailWithStderr(badSystem);
    });

    it('should report parse diagnostics for invalid target only', async ({ tempDir }) => {
      const badTargetFile = await tempDir.write('bad-target.json', '{');

      const run = await runCli(['validate', format, natSystem, badTargetFile]);

      expect(run).toFailWithStderr(badTargetFile);
    });

    it('should report parse diagnostics for both invalid files', async ({ tempDir }) => {
      const badSystem = await tempDir.write('bad-sys.json', '{');
      const badTargetFile = await tempDir.write('bad-target.json', '{');

      const run = await runCli(['validate', format, badSystem, badTargetFile]);

      expect(run).toFailWithStderr(badSystem);
      expect(run.stderr).toContain(badTargetFile);
    });

    it('should report semantic diagnostics for an invalid input', async ({ tempDir }) => {
      const badInput = await tempDir.write(invalidName, JSON.stringify(invalidBody));

      const run = await runCli(['validate', format, natSystem, badInput]);

      expect(run).toFailWithStderr(expectedSemantic);
    });
  },
);
