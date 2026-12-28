# Justify: Agent Guide

Justify is a suite for inference-rule logical systems. It is an npm-workspaces TypeScript monorepo.

The source of truth for types and validators is `formats/*.jtd.json` (JSON Type Definition). `docs/` is the next authority.

Node runs the `.ts` files directly with type stripping. All imports use explicit `.ts` extensions.

## Toolchain

- Node v24+ runs TS natively. Run the CLI with `npx @justify/cli ...`.
- `oxlint` is type-aware through `typeAware` and `typeCheck`; there is no separate `tsc` step.
- The pre-commit hook (husky, then lint-staged) runs `oxlint` and `oxfmt` on staged files.
- Run `npm run lint` before `npm run fmt`.

## Codegen

`formats/*.jtd.json`, `packages/markdown-dsl/formats/*.jtd.json`, `packages/markdown-dsl/formats/rule.peggyjs`, and `packages/validator/modules/*.ts` are hand-written sources. `npm run codegen` (scripts/codegen.sh) generates these files:

- `packages/core/codegen/*-types.d.ts`, `*-validator.ts`, and the barrel `types.d.ts`.
- `packages/markdown-dsl/codegen/*-types.d.ts`, `*-validator.ts`, `types.d.ts`, and `rule-parser.{js,d.ts}`.
- `packages/validator/codegen/fused.ts`. It fuses the validator `modules/*` passes with awk.

The generated output is committed. Do not edit it by hand, and skip `*/codegen/*` during code review (review the hand-written sources instead). After you edit a JTD schema, Peggy grammar, or validator module, run `npm run codegen`.

Prerequisites on PATH: `jtd-codegen` (`v0.4.1`, from the jtd-codegen GitHub releases), `jq`, and `awk`.

## Layout

- `formats/*.jtd.json`: the System, Query, and QueryResult schemas. They are authoritative over `docs/`.
- `packages/core`: generated types, JSON to each format conversion, Diagnostic API.
- `packages/cli`: the only input and output code. `main.ts` reads the files, runs the library code, renders diagnostics, and sets exit codes.
- `packages/validator`: semantic validation. Most other packages assume this passes.
- `packages/inferencer`: the microKanren query engine (`mk.ts`) and the rule codegen (`mk-codegen.ts`).
- `packages/tex-extractor`: TeX and KaTeX extraction for System files.
- `packages/markdown-dsl`: the Markdown DSL parsing pipeline, with extension support.
- `packages/playground`: the web playground (Preact/Vite with `@preact/compat`) with jsdom component tests.
- `attic/`: deprecated and likely outdated. Do not touch it unless explicitly requested.
- `examples/*`: the canonical samples (`nat`, `stlc-unit`) and non-example goldens (`examples/golden-tests/*`). Use them as integration oracles after semantic changes. Regenerate goldens with `node scripts/update-goldens.ts` (also run by `npm run codegen`).
- `packages/test-utils`: private `@justify/test-utils` workspace package with shared test builders (`builders.ts`) and golden loaders (`examples.ts`).
- `docs/*.md`: the human-readable and agent-readable format specifications. Read them before you write examples or tests.

## CLI (from the repo root)

```sh
npx @justify/cli validate system <system.json>
npx @justify/cli validate query <system.json> <query.json>
npx @justify/cli validate query-result <system.json> <query-result.json>
npx @justify/cli infer [-m] <system.json> <query.json>   # -m = machine-readable QueryResult
npx @justify/cli to-tex <system.json> > out.sty
npx @justify/cli from-markdown <system.jtf.md>
```

Stdout carries data only. Every diagnostic, read error, and usage error goes to stderr. See `packages/cli/README.md` for command exit codes and `from-markdown` partial output behavior.

## Testing

- Vitest is setup using projects. The root `vitest.config.ts` points to `packages/*`.
- The custom matchers are defined in `packages/*/test-setup.ts` and typed in `packages/*/vitest.d.ts` (or declared inside `packages/*/test-setup.ts`). Use them in new tests if available, and extend them if appropriate.
- To watch a CI run without verbose refresh logs, run `gh run watch <run-id> --compact --exit-status -i 15`.
- To inspect mutation survivors, download the `mutation-report` artifact and filter `mutation.json` with `jq`:

```sh
gh run download <run-id> -n mutation-report
jq '.files | to_entries[] | {file: .key, mutants: [.value.mutants[] | select(.status == "Survived" or .status == "NoCoverage") | {status, mutatorName, line: .location.start.line, replacement}]} | select(.mutants | length > 0)' mutation.json
```

## Conventions

- Lint rules live in `.oxlintrc.json` (run `npm run lint`). Do not duplicate them here.
- Use `import type` for type-only imports (`verbatimModuleSyntax` is on).
- Library code prefers errors as values, preferably using the `Diagnostic` API.
- Write commit messages as plain imperative sentences without conventional-commit prefixes (e.g., `Document the not_con constraint`).
