import assert from "node:assert/strict";
import { routeLabel } from "./routes.js";
import { points, total } from "./rules.js";
assert.deepEqual(
  points([1, 2, 3, 4, 5]),
  [1, 2, 3, 4, 5, 0, 15, 0, 0, 15, 30, 0],
);
assert.deepEqual(points([6, 6, 6, 6, 6]).slice(6), [30, 30, 0, 0, 0, 50]);
assert.deepEqual(points([3, 4, 3, 3, 4]).slice(6), [17, 0, 17, 0, 0, 0]);
assert.equal(total([3, 6, 9, 12, 15, 18]), 98);
assert.throws(() => points([1, 2, 3, 4, 5, 6]), RangeError);

assert.equal(total([2, 6, 9, 12, 15, 18, 30]), 92);
assert.equal(points([1, 3, 2, 4, 4])[9], 15);
assert.equal(points([2, 3, 4, 5, 6])[10], 30);
assert.equal(points([4, 4, 4, 4, 5])[7], 21);

function connection(local, remote) {
  const stats = new Map([
    ["transport", { type: "transport", selectedCandidatePairId: "pair" }],
    ["pair", { localCandidateId: "local", remoteCandidateId: "remote" }],
    ["local", { candidateType: local }],
    ["remote", { candidateType: remote }],
  ]);
  return { open: true, peerConnection: { getStats: async () => stats } };
}
assert.equal(await routeLabel(null), "未连接");
assert.equal(await routeLabel(connection("host", "srflx")), "P2P 直连");
assert.equal(await routeLabel(connection("relay", "host")), "TURN 中继");
assert.equal(await routeLabel(connection("host", "relay")), "TURN 中继");
assert.equal(
  await routeLabel(connection("host", undefined)),
  "已连接 · 路径未知",
);
