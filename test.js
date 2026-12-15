import assert from "node:assert/strict";
import { points, total } from "./rules.js";
assert.deepEqual(
  points([1, 2, 3, 4, 5]),
  [1, 2, 3, 4, 5, 0, 15, 0, 0, 15, 30, 0],
);
assert.deepEqual(points([6, 6, 6, 6, 6]).slice(6), [30, 30, 0, 0, 0, 50]);
assert.deepEqual(points([3, 4, 3, 3, 4]).slice(6), [17, 0, 17, 0, 0, 0]);
assert.equal(total([3, 6, 9, 12, 15, 18]), 98);
assert.throws(() => points([1, 2, 3, 4, 5, 6]), RangeError);
