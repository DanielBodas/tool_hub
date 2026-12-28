import { test } from "node:test";
import assert from "node:assert/strict";
import { moduleFor, selectUnitTests, unitFiles } from "./validation.mjs";

const files = [
  "tests/job-offer-benefits.test.mjs", "tests/baby-inventory.test.mjs",
  "src/modules/family-calendar/model.test.ts", "src/lib/toolAccess.test.ts",
];
test("module and page/API aliases select just the relevant tests", () => {
  for (const changed of [
    "src/modules/job-offer-evaluator/SalaryCalculation.tsx",
    "src/app/tools/job-offer-evaluator/page.tsx",
    "src/app/api/job-offer-evaluator/route.ts",
    "tests/job-offer-opportunities.test.mjs",
    "tests/browser/job-offers.smoke.mjs",
    "tests/browser/job-opportunities.fixture.mjs",
    "tests/job-offer-evaluator/score.test.ts",
    "tests/browser/job-offer-evaluator/new-fixture.mjs",
  ]) {
    assert.equal(moduleFor(changed), "job-offer-evaluator");
    assert.deepEqual(selectUnitTests(files, [changed]), [files[0]]);
  }
  assert.deepEqual(selectUnitTests(files, [
    "src/modules/baby-inventory/model.ts", "src/modules/family-calendar/model.ts",
  ]), [files[1], files[2]]);
});
test("shared or unknown changes expand coverage instead of skipping tests", () => {
  for (const changed of [
    null, ["src/lib/toolAccess.ts"], ["package-lock.json"], ["src/components/AppHeader.tsx"],
    ["scripts/validation.mjs"], ["src/app/api/auth/route.ts"], ["src/modules/shared/common.ts"],
    ["src/modules/job-offer-evaluator/SalaryCalculation.tsx", "src/app/globals.css"],
  ]) assert.deepEqual(selectUnitTests(files, changed), files);
});
test("tools without their own tests do not trigger unrelated applications", () => {
  assert.deepEqual(selectUnitTests(files, []), []);
  assert.deepEqual(selectUnitTests(files, ["src/modules/finance-tracker/FinanceTrackerModule.tsx"]), []);
  assert.deepEqual(selectUnitTests(files, ["src/modules/baby-leave-planner/model.ts", "src/modules/baby-inventory/model.ts"]), [files[1]]);
});
test("all unit tests discover project, module and script suites", () => {
  const discovered = unitFiles();
  for (const path of [...files, "scripts/check-route-motion-controller.test.mjs", "scripts/validation.test.mjs"])
    assert.ok(discovered.includes(path), path);
  assert.ok(discovered.every(path => !path.includes("node_modules") && !path.includes("/browser/")));
});
