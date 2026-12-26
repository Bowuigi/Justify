import { describe, expect, it } from 'vitest';

import { enoentMessage, natQueryEqual, natSystem, runCli, useTempDir } from './helpers.ts';

const temp = useTempDir('justify-cli-validate-');

const parseCases = [
  { label: 'system only', badSys: true, badTarget: false },
  { label: 'target only', badSys: false, badTarget: true },
  { label: 'both files', badSys: true, badTarget: true },
] as const;

type ValidTarget = { path: string } | { json: string };

async function resolveTarget(validTarget: ValidTarget): Promise<string> {
  if ('path' in validTarget) return validTarget.path;
  const target = await temp.write('valid-target.json', validTarget.json);
  return target;
}

const twoFileCommands: ReadonlyArray<{
  format: string;
  usage: string;
  validTarget: ValidTarget;
  invalidName: string;
  invalidBody: unknown;
  expectedSemantic?: string;
}> = [
  {
    format: 'query',
    usage: 'validate query <system-file> <query-file>',
    validTarget: { path: natQueryEqual },
    invalidName: 'unknown-rel.json',
    invalidBody: {
      variables: {},
      literals: {},
      max_results: 1,
      relation: 'nonexistent',
      args: [],
    },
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
          variables: { 'bad id!': { is: 'var', id: 'x', counter: 0 } },
          constraints: { neq: [], not_con: [] },
        },
      ],
    },
  },
];

describe('CLI subcommand dispatch', () => {
  it.each([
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

    expect([run.exitCode, run.stdout, run.stderr]).toEqual([1, '', stderr]);
  });
});

describe('CLI validate system', () => {
  it('should succeed and print All good! for a valid system file', async () => {
    const run = await runCli(['validate', 'system', natSystem]);

    expect([run.exitCode, run.stdout, run.stderr]).toEqual([0, 'All good!', '']);
  });

  it('should fail with usage error when given wrong number of arguments', async () => {
    const run = await runCli(['validate', 'system']);

    expect([run.exitCode, run.stdout, run.stderr]).toEqual([
      1,
      '',
      'Wrong number of arguments.\nUsage: justify validate system <file>',
    ]);
  });

  it('should fail with read error when the system file does not exist', async () => {
    const missing = temp.path('missing.json');

    const run = await runCli(['validate', 'system', missing]);

    expect([run.exitCode, run.stdout, run.stderr]).toEqual([1, '', enoentMessage(missing)]);
  });

  it('should fail with diagnostics for invalid JSON content', async () => {
    const invalid = await temp.write('invalid.json', '{not json');

    const run = await runCli(['validate', 'system', invalid]);

    expect([run.exitCode, run.stdout]).toEqual([1, '']);
    expect(run.stderr).toContain(invalid);
  });
});

describe.each(twoFileCommands)('CLI validate $format inputs', ({ format, usage, validTarget }) => {
  it('should succeed and print All good! for valid inputs', async () => {
    const target = await resolveTarget(validTarget);

    const run = await runCli(['validate', format, natSystem, target]);

    expect([run.exitCode, run.stdout, run.stderr]).toEqual([0, 'All good!', '']);
  });

  it('should fail with usage error when given wrong number of arguments', async () => {
    const run = await runCli(['validate', format, natSystem]);

    expect([run.exitCode, run.stdout, run.stderr]).toEqual([
      1,
      '',
      `Wrong number of arguments.\nUsage: justify ${usage}`,
    ]);
  });

  it.each(['system', 'target'] as const)(
    'should fail with exit code 1 when %s file cannot be read',
    async which => {
      const missing = temp.path(`missing-${which}.json`);
      const target = await resolveTarget(validTarget);
      const args =
        which === 'system'
          ? ['validate', format, missing, target]
          : ['validate', format, natSystem, missing];

      const run = await runCli(args);

      expect([run.exitCode, run.stdout, run.stderr]).toEqual([1, '', enoentMessage(missing)]);
    },
  );
});

describe.each(twoFileCommands)(
  'CLI validate $format diagnostics',
  ({ format, validTarget, invalidName, invalidBody, expectedSemantic }) => {
    it.each(parseCases)(
      'should report parse diagnostics for $label',
      async ({ badSys, badTarget }) => {
        const badSystem = await temp.write('bad-sys.json', '{');
        const badTargetFile = await temp.write('bad-target.json', '{');
        const goodTarget = await resolveTarget(validTarget);

        const run = await runCli([
          'validate',
          format,
          badSys ? badSystem : natSystem,
          badTarget ? badTargetFile : goodTarget,
        ]);

        expect([run.exitCode, run.stdout]).toEqual([1, '']);
        if (badSys) expect(run.stderr).toContain(badSystem);
        if (badTarget) expect(run.stderr).toContain(badTargetFile);
      },
    );

    it('should report semantic diagnostics for an invalid input', async () => {
      const badInput = await temp.write(invalidName, JSON.stringify(invalidBody));

      const run = await runCli(['validate', format, natSystem, badInput]);

      expect([run.exitCode, run.stdout]).toEqual([1, '']);
      expect(run.stderr).toContain(expectedSemantic ?? badInput);
    });
  },
);
