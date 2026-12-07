const test = require("node:test");
const assert = require("node:assert/strict");
const { shouldCancelPendingReactivation } = require("./reactivation-logic");

test("cancela quando existe compra posterior à pendência", () => {
  assert.equal(shouldCancelPendingReactivation("2026-12-05", "2026-11-06"), true);
});

test("não cancela quando a data da compra é igual", () => {
  assert.equal(shouldCancelPendingReactivation("2026-11-06", "2026-11-06"), false);
});

test("não cancela quando a data da compra é anterior", () => {
  assert.equal(shouldCancelPendingReactivation("2026-10-30", "2026-11-06"), false);
});

test("não cancela quando falta alguma data", () => {
  assert.equal(shouldCancelPendingReactivation(null, "2026-11-06"), false);
  assert.equal(shouldCancelPendingReactivation("2026-12-05", null), false);
});
