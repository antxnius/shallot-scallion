// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Small expression language for numbers in kits, e.g. "height * 0.5" or "index % 2 == 0 ? 1 : 0".
// Hand-written parser and interpreter: no eval, no Function, no property access on objects.

import { clamp, cosDeg, lerp, sinDeg, tanDeg } from "./dmath.ts";

export type Value = number | string;

export type Ast =
  | { op: "num"; value: number }
  | { op: "str"; value: string }
  | { op: "var"; name: string }
  | { op: "neg" | "not"; a: Ast }
  | { op: "bin"; kind: string; a: Ast; b: Ast }
  | { op: "if"; a: Ast; b: Ast; c: Ast }
  | { op: "call"; name: string; args: Ast[] };

export class ExpressionError extends Error {}

export interface ExpressionLimits {
  maxLength: number;
  maxDepth: number;
}

const DEFAULT: ExpressionLimits = { maxLength: 256, maxDepth: 24 };

/** Function name to allowed argument count [min, max]. */
export const FUNCTIONS: ReadonlyMap<string, readonly [number, number]> = new Map([
  ["min", [1, 8]],
  ["max", [1, 8]],
  ["floor", [1, 1]],
  ["ceil", [1, 1]],
  ["round", [1, 1]],
  ["abs", [1, 1]],
  ["sqrt", [1, 1]],
  ["sign", [1, 1]],
  ["clamp", [3, 3]],
  ["lerp", [3, 3]],
  ["mod", [2, 2]],
  ["sin", [1, 1]],
  ["cos", [1, 1]],
  ["tan", [1, 1]],
  ["rand", [1, 1]],
] as [string, [number, number]][]);

const PRECEDENCE: ReadonlyMap<string, number> = new Map([
  ["||", 1],
  ["&&", 2],
  ["==", 3],
  ["!=", 3],
  ["<", 4],
  ["<=", 4],
  [">", 4],
  [">=", 4],
  ["+", 5],
  ["-", 5],
  ["*", 6],
  ["/", 6],
  ["%", 6],
]);

type Token = { kind: "num" | "str" | "name" | "sym" | "end"; text: string; at: number };

const NUMBER = /(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d{1,3})?/y;
const NAME = /[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)?/y;
const SYMBOL = /\|\||&&|[=!<>]=|[-+*/%<>!?:(),]/y;

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  const match = (re: RegExp): string | null => {
    re.lastIndex = i;
    const m = re.exec(src);
    return m ? m[0] : null;
  };
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "\t" || c === "\n" || c === "\r") {
      i++;
      continue;
    }
    let text: string | null;
    let kind: Token["kind"];
    if (c === "'") {
      const end = src.indexOf("'", i + 1);
      if (end < 0) throw new ExpressionError(`unclosed text at character ${i + 1}`);
      out.push({ kind: "str", text: src.slice(i + 1, end), at: i });
      i = end + 1;
      continue;
    }
    if ((text = match(NUMBER))) kind = "num";
    else if ((text = match(NAME))) kind = "name";
    else if ((text = match(SYMBOL))) kind = "sym";
    else throw new ExpressionError(`unexpected "${c}" at character ${i + 1}`);
    out.push({ kind, text, at: i });
    i += text.length;
  }
  out.push({ kind: "end", text: "end of expression", at: src.length });
  return out;
}

/** Parse an expression. Throws ExpressionError with a readable message. */
export function parseExpression(src: string, limits: ExpressionLimits = DEFAULT): Ast {
  if (src.length > limits.maxLength) {
    throw new ExpressionError(`longer than ${limits.maxLength} characters`);
  }
  const tokens = tokenize(src);
  let pos = 0;
  let depth = 0;

  const fail = (t: Token): never => {
    throw new ExpressionError(`unexpected "${t.text}" at character ${t.at + 1}`);
  };
  const accept = (sym: string): boolean => {
    if (tokens[pos].kind === "sym" && tokens[pos].text === sym) {
      pos++;
      return true;
    }
    return false;
  };
  const expect = (sym: string): void => {
    if (!accept(sym)) fail(tokens[pos]);
  };
  const enter = (): void => {
    if (++depth > limits.maxDepth) throw new ExpressionError(`nested deeper than ${limits.maxDepth}`);
  };

  const ternary = (): Ast => {
    enter();
    const a = binary(1);
    let result = a;
    if (accept("?")) {
      const b = ternary();
      expect(":");
      result = { op: "if", a, b, c: ternary() };
    }
    depth--;
    return result;
  };

  const binary = (level: number): Ast => {
    let a = unary();
    for (;;) {
      const t = tokens[pos];
      const p = t.kind === "sym" ? PRECEDENCE.get(t.text) : undefined;
      if (p === undefined || p < level) return a;
      pos++;
      a = { op: "bin", kind: t.text, a, b: binary(p + 1) };
    }
  };

  const unary = (): Ast => {
    enter();
    let result: Ast;
    if (accept("-")) result = { op: "neg", a: unary() };
    else if (accept("+")) result = unary();
    else if (accept("!")) result = { op: "not", a: unary() };
    else result = primary();
    depth--;
    return result;
  };

  const primary = (): Ast => {
    const t = tokens[pos++];
    if (t.kind === "num") {
      const value = Number(t.text);
      if (!Number.isFinite(value)) throw new ExpressionError(`number too large: ${t.text}`);
      return { op: "num", value };
    }
    if (t.kind === "str") return { op: "str", value: t.text };
    if (t.kind === "name") {
      if (!accept("(")) return { op: "var", name: t.text };
      const arity = FUNCTIONS.get(t.text);
      if (!arity) throw new ExpressionError(`unknown function "${t.text}"`);
      const args: Ast[] = [];
      if (!accept(")")) {
        do args.push(ternary());
        while (accept(","));
        expect(")");
      }
      if (args.length < arity[0] || args.length > arity[1]) {
        throw new ExpressionError(`${t.text}() takes ${arity[0] === arity[1] ? arity[0] : `${arity[0]} to ${arity[1]}`} argument(s), got ${args.length}`);
      }
      return { op: "call", name: t.text, args };
    }
    if (t.kind === "sym" && t.text === "(") {
      const a = ternary();
      expect(")");
      return a;
    }
    return fail(t);
  };

  const ast = ternary();
  if (tokens[pos].kind !== "end") fail(tokens[pos]);
  return ast;
}

/** Names of all variables an expression reads. */
export function variablesOf(ast: Ast, out: Set<string> = new Set()): Set<string> {
  switch (ast.op) {
    case "var":
      out.add(ast.name);
      break;
    case "neg":
    case "not":
      variablesOf(ast.a, out);
      break;
    case "bin":
      variablesOf(ast.a, out);
      variablesOf(ast.b, out);
      break;
    case "if":
      variablesOf(ast.a, out);
      variablesOf(ast.b, out);
      variablesOf(ast.c, out);
      break;
    case "call":
      for (const a of ast.args) variablesOf(a, out);
      break;
  }
  return out;
}

export interface Scope {
  /** Value of a variable; undefined if unknown. */
  get(name: string): Value | undefined;
  /** Random number in [0, 1) for a channel. */
  rand(channel: number): number;
}

function num(v: Value): number {
  if (typeof v !== "number") throw new ExpressionError(`text '${v}' used as a number`);
  return v;
}

function truthy(v: Value): boolean {
  return v !== 0 && v !== "";
}

/** Evaluate an expression. Throws ExpressionError for unknown names and text used as number. */
export function evaluate(ast: Ast, scope: Scope): Value {
  switch (ast.op) {
    case "num":
    case "str":
      return ast.value;
    case "var": {
      const v = scope.get(ast.name);
      if (v === undefined) throw new ExpressionError(`unknown name "${ast.name}"`);
      return v;
    }
    case "neg":
      return -num(evaluate(ast.a, scope));
    case "not":
      return truthy(evaluate(ast.a, scope)) ? 0 : 1;
    case "if":
      return evaluate(truthy(evaluate(ast.a, scope)) ? ast.b : ast.c, scope);
    case "bin": {
      if (ast.kind === "&&") {
        return truthy(evaluate(ast.a, scope)) && truthy(evaluate(ast.b, scope)) ? 1 : 0;
      }
      if (ast.kind === "||") {
        return truthy(evaluate(ast.a, scope)) || truthy(evaluate(ast.b, scope)) ? 1 : 0;
      }
      const left = evaluate(ast.a, scope);
      const right = evaluate(ast.b, scope);
      if (ast.kind === "==") return left === right ? 1 : 0;
      if (ast.kind === "!=") return left !== right ? 1 : 0;
      const a = num(left);
      const b = num(right);
      switch (ast.kind) {
        case "+":
          return a + b;
        case "-":
          return a - b;
        case "*":
          return a * b;
        case "/":
          return a / b;
        case "%":
          return b === 0 ? NaN : a - b * Math.floor(a / b);
        case "<":
          return a < b ? 1 : 0;
        case "<=":
          return a <= b ? 1 : 0;
        case ">":
          return a > b ? 1 : 0;
        default:
          return a >= b ? 1 : 0;
      }
    }
    case "call": {
      const v = ast.args.map((a) => num(evaluate(a, scope)));
      switch (ast.name) {
        case "min":
          return v.reduce((p, c) => Math.min(p, c));
        case "max":
          return v.reduce((p, c) => Math.max(p, c));
        case "floor":
          return Math.floor(v[0]);
        case "ceil":
          return Math.ceil(v[0]);
        case "round":
          return Math.round(v[0]);
        case "abs":
          return Math.abs(v[0]);
        case "sqrt":
          return Math.sqrt(v[0]);
        case "sign":
          return v[0] > 0 ? 1 : v[0] < 0 ? -1 : 0;
        case "clamp":
          return clamp(v[0], v[1], v[2]);
        case "lerp":
          return lerp(v[0], v[1], v[2]);
        case "mod":
          return v[1] === 0 ? NaN : v[0] - v[1] * Math.floor(v[0] / v[1]);
        case "sin":
          return sinDeg(v[0]);
        case "cos":
          return cosDeg(v[0]);
        case "tan":
          return tanDeg(v[0]);
        default:
          return scope.rand(Math.floor(v[0]));
      }
    }
  }
}
