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
    [], ["src/lib/toolAccess.ts"], ["package-lock.json"], ["src/components/AppHeader.tsx"],
    ["src/modules/baby-leave-planner/model.ts"], ["scripts/validation.mjs"],
    ["src/modules/job-offer-evaluator/SalaryCalculation.tsx", "src/app/globals.css"],
  ]) assert.deepEqual(selectUnitTests(files, changed), files);
});
test("all unit tests discover project, module and script suites", () => {
  const discovered = unitFiles();
  for (const path of [...files, "scripts/check-route-motion-controller.test.mjs", "scripts/validation.test.mjs"])
    assert.ok(discovered.includes(path), path);
  assert.ok(discovered.every(path => !path.includes("node_modules") && !path.includes("/browser/")));
});
