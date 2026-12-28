# `@justify/cli`

Command-line interface for Justify.

## Usage

Run from the repository root:

```sh
npx @justify/cli validate system <system.json>
npx @justify/cli validate query <system.json> <query.json>
npx @justify/cli validate query-result <system.json> <query-result.json>
npx @justify/cli infer [-m] <system.json> <query.json>   # -m = machine-readable QueryResult
npx @justify/cli to-tex <system.json> > out.sty
npx @justify/cli from-markdown <system.jtf.md>
```

## Streams and exit codes

- Stdout carries data only. Every diagnostic, read error, and usage error goes to stderr.
- The CLI exits `0` only on a clean run, and exits `1` when it prints a diagnostic.
- If `from-markdown` produces diagnostics during conversion, it prints them to stderr, prints the partial converted JSON to stdout, and exits `1`.
