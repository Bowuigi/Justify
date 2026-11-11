import type { System } from '@justify/core';

import * as MK from './mk.ts';

/*
Every relation in inference-rule style
```
[[ Relation relationName(args...) ]]

premise1(args...) ...
------------------------- [Rule1]
relationName(match1, ...)

...
```

Can be represented in miniKanren like so:
```
defrel relationName(args...) {
  disj {
    [Rule1] fresh (vars...) $ conj {
      arg1 == match1
      ...
      premise1(args...)
      ...
    }
    ...
  }
}
```
*/
// oxlint-disable-next-line max-lines-per-function
export function toRelationStore(
  system: System,
): Record<string, (relArgs: Array<MK.Term>) => MK.Goal> {
  const relStore: Record<string, (relArgs: Array<MK.Term>) => MK.Goal> = {};
  for (const [relName, relData] of Object.entries(system.relations)) {
    relStore[relName] = (relArgs: Array<MK.Term>): MK.Goal => {
      const argPool = Object.fromEntries(relData.arguments.map((arg, ix) => [arg.id, relArgs[ix]]));
      return MK.delay(
        MK.disjN(
          ...relData.rules.map(
            rule =>
              MK.wrapLogs(
                rule.rule.id,
                relName,
                relArgs,
                MK.fresh(
                  Object.keys(rule.variables),
                  pool =>
                    MK.conjN(
                      ...Object.entries(rule.patterns).map(([argVar, poolValue]) =>
                        MK.eq(
                          // Catched by validator
                          argPool[argVar]!,
                          MK.convertTermWithPool(poolValue, pool, Object.keys(rule.literals)),
                        ),
                      ),
                      ...rule.premises.map(({ relation, args }) =>
                        // Catched by validator
                        relStore[relation]!(
                          args.map(a =>
                            MK.convertTermWithPool(a, pool, Object.keys(rule.literals)),
                          ),
                        ),
                      ),
                    ), // conjN
                ), // fresh
              ), // wrapLogs
          ), // rules.map
        ), // disjN
      ); // delay
    }; // relStore[relName]
  } // for

  relStore.prim_neq = (relArgs: Array<MK.Term>): MK.Goal =>
    MK.wrapLogs('prim', 'prim_neq', relArgs, MK.neq(relArgs[0]!, relArgs[1]!));

  relStore.prim_not_con = (relArgs: Array<MK.Term>): MK.Goal => {
    const con = relArgs[0]!;
    const term = relArgs[1]!;
    if (con.is !== 'con') throw new Error('Should have been catched by the validator');
    return MK.wrapLogs('prim', 'prim_not_con', relArgs, MK.notCon(con.from, con.tag, term));
  };

  return relStore;
}
