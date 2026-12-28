import { fc, it } from '@fast-check/vitest';
import { describe, expect } from 'vitest';

import { conjN, delay, disjN, eq, run, type Goal } from '../mk.ts';
import { lit, var_, type Solution } from './helpers.ts';

function boundGoal(variableId: string, label: string): Goal {
  return eq(var_(variableId, 0), lit(label));
}

function failedGoal(): Goal {
  return eq(lit('expected'), lit('actual'));
}

function controlledDisjunction(): Goal {
  return disjN(
    boundGoal('result', 'first'),
    boundGoal('result', 'second'),
    boundGoal('result', 'third'),
  );
}

function boundLabel(solution: Solution, variableId: string): string {
  const bound = solution.subst.lastKey(key => key.id === variableId);
  expect.assert(bound?.is === 'lit', `Expected ${variableId} to be bound to a literal.`);
  return bound.id;
}

function labels(solutions: Array<Solution>, variableId: string): Array<string> {
  return solutions.map(solution => boundLabel(solution, variableId));
}

function divergingGoal(): Goal {
  return delay(state => divergingGoal()(state));
}

describe('run', () => {
  // Suspected production bug in mk.ts: run(0, goal) eagerly pulls the goal before takeStream.
  // A diverging goal passed with max_results = 0 will hang, so keep this test finite.
  it('should return no solutions when zero solutions are requested', () => {
    const solutions = run(0, controlledDisjunction());

    expect(solutions).toEqual([]);
  });

  it('should return only the first solution without forcing the remaining stream', () => {
    const tail = delay(() => {
      throw new Error('Tail stream should not be forced when max results is 1.');
    });

    const solutions = run(1, disjN(boundGoal('result', 'first'), tail));

    expect(labels(solutions, 'result')).toEqual(['first']);
  });

  it('should return all requested solutions in order', () => {
    const solutions = run(3, controlledDisjunction());

    expect(labels(solutions, 'result')).toEqual(['first', 'second', 'third']);
  });

  it.prop([fc.array(fc.constantFrom('a', 'b', 'c', 'd')), fc.integer({ min: -1, max: 6 })])(
    'should return at most the requested number of solutions in branch order',
    (branchLabels, limit) => {
      const goal = disjN(...branchLabels.map(label => boundGoal('result', label)));
      const expected = limit <= 0 ? [] : branchLabels.slice(0, limit);

      const solutions = run(limit, goal);

      expect(labels(solutions, 'result')).toEqual(expected);
    },
  );
});

describe('disjN', () => {
  it('should return no solutions for an empty disjunction', () => {
    const solutions = run(1, disjN());

    expect(solutions).toEqual([]);
  });

  it('should continue after a failed branch', () => {
    const solutions = run(1, disjN(failedGoal(), boundGoal('result', 'after-failure')));

    expect(labels(solutions, 'result')).toEqual(['after-failure']);
  });

  it('should return no solutions when every branch fails', () => {
    const solutions = run(1, disjN(failedGoal(), failedGoal()));

    expect(solutions).toEqual([]);
  });

  it('should still find solutions from a right branch when the left branch diverges', () => {
    const solutions = run(1, disjN(divergingGoal(), boundGoal('result', 'reachable')));

    expect(labels(solutions, 'result')).toEqual(['reachable']);
  });

  it.prop([fc.array(fc.constantFrom('a', 'b', 'c'), { size: '-1' })])(
    'should treat empty disjN as left and right identity',
    branchLabels => {
      const goal = disjN(...branchLabels.map(label => boundGoal('result', label)));
      const max = branchLabels.length + 1;

      const base = labels(run(max, goal), 'result');
      const leftId = labels(run(max, disjN(disjN(), goal)), 'result');
      const rightId = labels(run(max, disjN(goal, disjN())), 'result');

      expect(leftId).toEqual(base);
      expect(rightId).toEqual(base);
    },
  );
});

describe('conjN identity', () => {
  it('should return exactly one unchanged solution for an empty conjunction', () => {
    const solutions = run(2, conjN());

    expect(solutions).toHaveLength(1);
    expect(solutions[0]!).toHaveBindings([]);
    expect(solutions[0]!.constraints).toEqual({ neq: [], not_con: [] });
    expect(solutions[0]!.log).toEqual([]);
    expect(solutions[0]!.counter).toBe(0);
  });

  it('should compose cleanly as a branch inside disjN', () => {
    const solutions = run(2, disjN(conjN(), boundGoal('result', 'second')));

    expect(solutions).toHaveLength(2);
    expect(solutions[0]!).toHaveBindings([]);
    expect(boundLabel(solutions[1]!, 'result')).toBe('second');
  });
});

describe('conjN branching', () => {
  it('should keep successful branches in their controlled order', () => {
    const solutions = run(
      3,
      conjN(
        boundGoal('left', 'left-value'),
        disjN(boundGoal('right', 'right-one'), boundGoal('right', 'right-two')),
      ),
    );

    expect(
      solutions.map(solution => ({
        left: boundLabel(solution, 'left'),
        right: boundLabel(solution, 'right'),
      })),
    ).toEqual([
      { left: 'left-value', right: 'right-one' },
      { left: 'left-value', right: 'right-two' },
    ]);
  });

  it('should return no solutions when a conjunction branch fails', () => {
    const solutions = run(1, conjN(boundGoal('left', 'left-value'), failedGoal()));

    expect(solutions).toEqual([]);
  });

  it('should backtrack from a failed branch into a later successful branch', () => {
    const solutions = run(
      1,
      conjN(boundGoal('left', 'left-value'), disjN(failedGoal(), boundGoal('right', 'recovered'))),
    );

    expect(
      solutions.map(solution => ({
        left: boundLabel(solution, 'left'),
        right: boundLabel(solution, 'right'),
      })),
    ).toEqual([{ left: 'left-value', right: 'recovered' }]);
  });

  it('should propagate solutions through conjN when the first goal is delayed', () => {
    const delayedLeft = delay(state =>
      disjN(boundGoal('left', 'first'), boundGoal('left', 'second'))(state),
    );

    const solutions = run(2, conjN(delayedLeft, boundGoal('right', 'done')));

    expect(
      solutions.map(solution => ({
        left: boundLabel(solution, 'left'),
        right: boundLabel(solution, 'right'),
      })),
    ).toEqual([
      { left: 'first', right: 'done' },
      { left: 'second', right: 'done' },
    ]);
  });
});

describe('delay', () => {
  it('should not evaluate its goal until the stream is forced', () => {
    let initialState: Parameters<Goal>[0] | undefined;
    // Suspected production bug in mk.ts: run(0, goal) eagerly invokes goal before takeStream.
    run(0, state => {
      initialState = state;
      return { is: 'nil' };
    });
    expect.assert(initialState !== undefined, 'Expected to capture the initial state.');
    let evaluationCount = 0;
    const delayed = delay(() => {
      evaluationCount++;
      return { is: 'nil' };
    });

    const stream = delayed(initialState);

    expect(evaluationCount).toBe(0);
    expect.assert(stream.is === 'delayed', 'Expected a delayed stream.');

    const forced = stream.force();

    expect(evaluationCount).toBe(1);
    expect(forced.is).toBe('nil');
  });
});
