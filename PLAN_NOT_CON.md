# Plan: `prim_not_con` constraint

## Final goal

Add a built-in relation `prim_not_con` to Justify. It asserts that a term is not one specific constructor.

- The relation has two arguments: a fully qualified constructor tag and a term.
- The tag is written as a nullary constructor with an explicit category: `(from/tag)`.
- The relation succeeds when the term is a literal, a different constructor, or still unresolved.
- The relation fails when the term has exactly `from/tag` as its constructor.
- An unresolved term leaves a deferred constraint. Constraint order is irrelevant.
- The constraint renders as `<term> is not the constructor <from>/<tag>` in the CLI, in TeX, and in the playground.

The existing syntax-category annotations and their tests stay. Do not update `docs/QueryResult.md`.

## Relevant context

### Toolchain

- Run `npm run codegen` after a change to a JTD schema or a validator module. Dependencies are already installed.
- Tests use Vitest with projects. Test files live in `packages/*/tests/`.

### Existing `prim_neq` template

Use `prim_neq` as the reference for every layer.

- Schema: `formats/query-result.jtd.json` has `solutions[].constraints.neq`, an array of `{a, b}` derivation terms. `neq` is a required property.
- Generated types: `packages/core/codegen/query-result-types.d.ts` and `packages/core/codegen/types.d.ts`.
- Generated JSON validator: `packages/core/codegen/query-result-validator.ts`.
- Constraint model: `packages/inferencer/mk.ts`.
  - `Constraints` holds `neq`.
  - `isSubstitutionInconsistent` rejects a substitution that violates a constraint.
  - `cleanConstraints` walks terms through the substitution and drops constraints with no variables.
  - `run` initializes `constraints`.
  - `eq` re-checks constraints after every unification.
  - `neq` appends a constraint and checks it immediately.
- Primitive registration: `packages/inferencer/mk-codegen.ts` sets `relStore.prim_neq`.
- Result mapping: `packages/inferencer/lib.ts` returns `cleanConstraints` directly as `QueryResultSolutionConstraints`. Keep the internal and output shapes structurally compatible.
- Validator modules: `packages/validator/modules/correct-argument-count.ts` and `only-defined-relations.ts`.
- Validator driver: `packages/validator/driver.ts` loops over `constraints.neq` and premise/query arguments.
- Location paths: `packages/validator/module-common.ts` defines `DTLocationPath`.
- CLI: `packages/cli/render.ts`, function `prettySolution`.
- TeX: `packages/tex-extractor/lib.ts`.
  - `extractDerivationTeX` picks the rule label.
  - `extractTeX` defines the `\jr<relation>` macros.
  - `commandOf` builds the relation command.
- Playground: `packages/playground/lib/try.ts` and `packages/playground/components/try-tool.tsx`.
- Tests: `packages/validator/tests/prim-neq.test.ts`, `packages/inferencer/tests/mk-neq.test.ts`, `packages/inferencer/tests/prim-neq.test.ts`, `packages/tex-extractor/tests/derivation.test.ts`, `packages/playground/tests/try.test.ts`, `packages/playground/tests/try-tool.test.tsx`.

### Annotation syntax

The grammar already parses `(from/tag)` as a nullary constructor.

- Rule: `Constructor` in `packages/markdown-dsl/formats/rule.peggyjs` accepts an optional `from:` prefix.
- Conversion: `convertTerm` in `packages/markdown-dsl/mod.ts` uses the explicit `from` when present and infers it otherwise.
- The Markdown DSL needs no production change. A premise such as `prim_not_con (bool/true) e` already parses and converts.

### Generator constraint

`packages/validator/codegen/fused.ts` is generated from the modules by `scripts/generate-fused-traversal-for-validator.awk`. All modules that export the same `on...` function are fused into one entry point. Keep the signatures of a fused function identical across modules.

### Rules

- Do not edit `attic/`.
- Do not edit generated code by hand. Change the source, then run `npm run codegen`.
- Do not update `docs/QueryResult.md`.
- Report errors as values. Use the `Diagnostic` API in library code.

## Methodology

0. Assume that all previous phases are complete when you start phase N. Do not implement later phases early, even when a later change looks small.
1. Read the phase, then write its acceptance tests first:
   - Test-in-code criteria become Vitest tests in the listed package.
   - Agent-tested criteria become a short experiment that you run. Use `/tmp/pi-experiments/*` for scratch files. Clean up after the experiment.
2. Run the tests. They must fail for the right reason.
3. Implement the phase.
4. Run the tests, `npm run lint`, and `npm run fmt`. Repeat until every criterion of the phase passes.
5. Stop. Report the changed files and the test results.

## Plan phases

## Phase 1: Schema and type plumbing

### Goal of phase 1

Add the `not_con` constraint to the QueryResult schema and make every package compile with the new required property. The new constraint stays inert in this phase.

### Description of phase 1

Add a required `not_con` property to `solutions[].constraints` in `formats/query-result.jtd.json`. Each element has:

- `from`: an `identifier`.
- `tag`: an `identifier`.
- `term`: a `derivation-term`.

Run `npm run codegen`. Inspect the generated `QueryResultSolutionConstraintsNotCon` type and the generated JSON validator.

Add the matching `DTLocationPath` variant for the constraint term. The path ends with `['constraints', 'not_con', number, 'term', ...]`.

Make the new property inert but present:

- Add `not_con` to the internal `Constraints` type in `packages/inferencer/mk.ts`.
- Initialize it as an empty array in `run`.
- Pass it through `cleanConstraints`. It stays empty in this phase.
- Update every object literal of type `QueryResultSolutionConstraints` in tests and snapshots. The type checker finds them.
- Add an empty loop for `constraints.not_con` in `validateQueryResult`, or include it in a shared constraint path.

Do not add inference behavior, validator rules, or rendering in this phase.

### Acceptance criteria of phase 1

Agent-tested:

- `npm run codegen` runs without error and produces a generated type with `from`, `tag`, and `term`.
- `npm run lint` and `npm run fmt` succeed.

Test-in-code-tested (`packages/core/tests/`):

- A QueryResult without `not_con` is rejected with a missing-required-property error.
- A QueryResult with `not_con: []` is accepted.
- A QueryResult with a `not_con` element that misses `term` is rejected.
- A QueryResult with a `not_con` element of the right shape is accepted.

## Phase 2: Inferencer semantics

### Goal of phase 2

Implement the deferred `not_con` constraint in the microKanren engine and register the `prim_not_con` primitive.

### Description of phase 2

Extend the internal `Constraints` type with:

- `not_con: Array<{ from: string; tag: string; term: Term }>`.

Add a goal `notCon(from, tag, term)`. The goal appends the constraint and rejects the branch immediately when the current substitution already makes `term` equal to the forbidden constructor. Otherwise it continues with the new constraint in the state. It never unifies.

Extend `isSubstitutionInconsistent`:

- Walk the constraint term through the substitution.
- Report an inconsistency only when the term is a `con` with the same `from` and same `tag`.
- A literal or a different constructor satisfies the constraint.
- An unresolved variable keeps the constraint pending.

Extend `cleanConstraints`:

- Walk the term through the substitution.
- Keep the constraint only when the walked term still contains a variable.
- Drop it when the term is resolved to anything else.

Register the primitive in `packages/inferencer/mk-codegen.ts`:

- Store `relStore.prim_not_con`.
- Read the tag from the first argument. It is a `con` term.
- Build the goal with its `from` and `tag`, and the second argument as the term.
- Wrap the goal in `wrapLogs('prim', 'prim_not_con', relArgs, ...)` like `prim_neq`.

Do not change the output shape. `cleanConstraints` already returns the fields that the generated type needs.

### Acceptance criteria of phase 2

Agent-tested:

- A scratch query shows that a constraint added before the binding still fails after the binding.
- A scratch query shows that a constraint added after the binding behaves the same.

Test-in-code-tested (`packages/inferencer/tests/`):

- An unbound term produces a pending `not_con` constraint in the solution.
- A term bound to the forbidden constructor makes the branch fail.
- A term bound to a different constructor makes the constraint disappear.
- A term bound to a literal makes the constraint disappear.
- The constraint works when it appears before the binding and after the binding.
- The constraint works when nested inside a constructor argument.
- The final constraint has `from`, `tag`, and a resolved `term`.
- `prim_not_con` as a top-level query works.
- The derivation leaf has relation `prim_not_con` and rule `prim`.

## Phase 3: Validator semantics

### Goal of phase 3

Validate systems, queries, and QueryResults that use `prim_not_con`. Reject bad tag arguments with a clear diagnostic.

### Description of phase 3

Treat `prim_not_con` as a reserved built-in relation everywhere that `prim_neq` is handled. Use one shared list of primitive relation names where practical.

`packages/validator/modules/only-defined-relations.ts`:

- Reject a user relation named `prim_not_con`.
- Exempt `prim_not_con` from undefined-relation errors in premises and queries.

`packages/validator/modules/correct-argument-count.ts`:

- Expect two arguments for a `prim_not_con` premise and a `prim_not_con` query. Use the ids `tag` and `term`.
- Add error `CAC-T`: its tag argument must be a `con` term with zero arguments.
- Ensure `CAC-M` does not fire for its tag argument.

`packages/validator/driver.ts`:

- Do not run the generic term traversal on the tag argument of `prim_not_con`. The generic traversal reports `CAC-M` for a non-nullary constructor.
- Validation of the tag must still cover:
  - Identifier validity for `from` and `tag`.
  - Existence of the syntax category and the constructor.
  - The nullary requirement from `CAC-T`.
- Use a fused `onPrimitiveTag` pass for this. Add it to `correct-argument-count.ts`, `only-defined-syntax.ts`, and `valid-identifiers.ts` with the same signature, then run `npm run codegen`.
- The second argument uses the normal term traversal.

Extend `validateQueryResult` to walk every resolved `not_con` term with `onDerivationTerm` and the new `DTLocationPath` variant. The `from` and `tag` fields are plain identifiers and need no term validation.

### Acceptance criteria of phase 3

Agent-tested:

- A system with a nullary `(from/tag)` tag validates cleanly.
- A system that uses `prim_not_con` as a user relation name is rejected.
- A premise with one argument is rejected with `CAC-M`.
- A premise with three arguments is rejected with `CAC-E`.

Test-in-code-tested (`packages/validator/tests/`):

- A valid system with a `prim_not_con` premise and a valid query produce no diagnostics.
- A top-level `prim_not_con` query with two arguments produces no undefined-relation error.
- A reserved relation named `prim_not_con` produces `ODR-R`.
- A tag that is a `ref` produces `CAC-T`.
- A tag that is a non-nullary constructor produces `CAC-T` and does not produce `CAC-M`.
- A tag with an undefined syntax category produces `ODS-S`.
- A tag with an undefined constructor produces `ODS-C`.
- A tag with an invalid identifier produces `VI-I`.
- A QueryResult with an invalid `not_con.term` produces a diagnostic at the `term` location.

Test-in-code-tested (`packages/markdown-dsl/tests/`):

- The pipeline converts `prim_not_con (bool/true) e` to a premise whose first argument is a nullary `con` with `from: "bool"` and `tag: "true"`.
- The extracted system validates with no diagnostics.
- An unannotated tag constructor still falls back to `<unknown>` and produces the existing diagnostics.

## Phase 4: CLI and TeX rendering

### Goal of phase 4

Render the new constraint and its derivation leaf on the CLI and in TeX.

### Description of phase 4

CLI, `packages/cli/render.ts`:

- Show the `Constraints` heading when either `neq` or `not_con` has entries.
- Print each `not_con` entry as `<term> is not the constructor <from>/<tag>`.
- Use `prettyTerm` for the term.

TeX, `packages/tex-extractor/lib.ts`:

- Add a built-in relation macro for `prim_not_con` with two arguments.
- Render the tag argument as plain `from/tag` text, not as the constructor syntax symbol. Special-case the first argument in `extractDerivationTeX` for this relation.
- Use `$\!\not\equiv\!$` as the rule label of a `prim_not_con` derivation leaf.
- Keep the second argument rendered as a normal derivation term.

### Acceptance criteria of phase 4

Agent-tested:

- A CLI run on a system that leaves a `not_con` constraint prints the exact sentence `<term> is not the constructor <from>/<tag>`.
- A TeX export contains a working `\jrPrimNotCon` macro.

Test-in-code-tested (`packages/cli/tests/` and `packages/tex-extractor/tests/`):

- The CLI shows one line per `not_con` constraint under a single `Constraints` heading.
- The CLI shows both `neq` and `not_con` lines when both exist.
- The TeX output defines `\jrPrimNotCon`.
- A `prim_not_con` leaf renders with `$\!\not\equiv\!$`.
- The tag argument in the relation command is the plain `from/tag` text.

## Phase 5: Playground rendering

### Goal of phase 5

Show the new constraint in the playground constraint list, with the same meaning as `prim_neq` has today.

### Description of phase 5

Change `TryConstraint` in `packages/playground/lib/try.ts` to a discriminated union:

- `{ kind: 'neq'; left: string; right: string }`.
- `{ kind: 'not_con'; term: string; constructor: string }`.

Update `findUnboundVariables` to collect variable ids from the `not_con.term` as well as `neq` terms. Update `toTrySolution` to map both constraint kinds.

Update `ConstraintRows` in `packages/playground/components/try-tool.tsx` to switch on the constraint kind:

- `neq` keeps the current `left ≠ right` rendering.
- `not_con` renders the term, then the text `is not the constructor`, then the `from/tag` text as plain text.

Update every fixture and snapshot that constructs `{ neq: [] }`.

### Acceptance criteria of phase 5

Agent-tested:

- A query that leaves a pending `not_con` constraint shows it in the Constraints section in a browser session.

Test-in-code-tested (`packages/playground/tests/`):

- `toTrySolution` maps a `not_con` constraint to `{ kind: 'not_con', ... }`.
- `findUnboundVariables` reports variables that only appear in `not_con.term`.
- `try-tool` renders `term is not the constructor from/tag` for a pending `not_con` constraint.
- Empty constraints still hide the Constraints section.
- A solution with both constraint kinds renders both.
