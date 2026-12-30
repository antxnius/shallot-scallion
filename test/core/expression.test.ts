// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import { ExpressionError, parseExpression } from "../../src/core/index.ts";
import { evaluate } from "../../src/core/expression.ts";

const scope = { get: (n: string) => new Map<string, number | string>([["a", 3], ["b", 4], ["style", "round"], ["param.a", 9]]).get(n), rand: () => 0.25 };
const run = (s: string): number | string => evaluate(parseExpression(s), scope);

test("expressions follow the usual rules", () => {
  const cases: [string, number | string][] = [
    ["1 + 2 * 3", 7],
    ["(1 + 2) * 3", 9],
    ["10 - 4 - 3", 3],
    ["-a + b", 1],
    ["2 - -3", 5],
    ["-7 % 3", 2],
    ["a < b && b < 5", 1],
    ["a > b || 0", 0],
    ["!a", 0],
    ["a == 3 ? 10 : 20", 10],
    ["0 ? 1 : 0 ? 2 : 3", 3],
    ["style == 'round'", 1],
    ["style != 'round' ? 1 : 2", 2],
    ["min(5, a, b) + max(1, 2)", 5],
    ["clamp(9, 0, 5) + lerp(0, 10, 0.5)", 10],
    ["sin(90) + cos(180)", 0],
    ["floor(2.7) + ceil(2.1) + round(2.5) + abs(-1) + sign(-5) + sqrt(16)", 12],
    ["rand(3)", 0.25],
    ["param.a", 9],
    [".5 + 1e1", 10.5],
  ];
  for (const [text, want] of cases) assert.equal(run(text), want, text);
});

test("bad expressions give a readable error", () => {
  for (const text of ["", "1 +", "(1", "1)", "a b", "foo(1)", "min()", "sqrt(1, 2)", "a = 3", "a; b", "a[0]", "`x`", "'open", "1e999", "a.b.c", "x => x", "constructor(1)"]) {
    assert.throws(() => run(text), ExpressionError, text);
  }
  assert.throws(() => run("style + 1"), /used as a number/);
  assert.throws(() => run("__proto__"), /unknown name/);
  assert.throws(() => parseExpression("(".repeat(100) + "1" + ")".repeat(100)), /nested deeper/);
  assert.throws(() => parseExpression("-".repeat(200) + "1"), /nested deeper/);
  assert.throws(() => parseExpression("1+".repeat(200) + "1"), /longer than/);
});
