import { after, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  isUserAllowedForTool,
  isToolVisibleWithoutAccess,
  isToolVisibleForUser,
} from "./toolAccess.ts";

describe("toolAccess", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  after(() => {
    process.env = originalEnv;
  });

  describe("isUserAllowedForTool", () => {
    it("allows admin users unconditionally", () => {
      assert.equal(isUserAllowedForTool("finance-tracker", null, "admin"), true);
      assert.equal(isUserAllowedForTool("finance-tracker", "anyone@test.com", "admin"), true);
    });

    it("denies access if email is missing or empty", () => {
      assert.equal(isUserAllowedForTool("finance-tracker", null, "user"), false);
      assert.equal(isUserAllowedForTool("finance-tracker", "", "user"), false);
    });

    it("denies access if ALLOWED_USERS is not set", () => {
      delete process.env.TEST_TOOL_ALLOWED_USERS;
      assert.equal(isUserAllowedForTool("test-tool", "user@test.com", "user"), false);
    });

    it("allows user if email is in ALLOWED_USERS whitelist", () => {
      process.env.TEST_TOOL_ALLOWED_USERS = "user1@test.com, user2@test.com";
      assert.equal(isUserAllowedForTool("test-tool", "user1@test.com", "user"), true);
      assert.equal(isUserAllowedForTool("test-tool", "USER2@TEST.COM", "user"), true);
      assert.equal(isUserAllowedForTool("test-tool", "user3@test.com", "user"), false);
    });
  });

  describe("isToolVisibleWithoutAccess", () => {
    it("returns false by default when env var is not set", () => {
      delete process.env.TEST_TOOL_VISIBLE_WITHOUT_ACCESS;
      assert.equal(isToolVisibleWithoutAccess("test-tool"), false);
    });

    it("returns false when set to false or 0", () => {
      process.env.TEST_TOOL_VISIBLE_WITHOUT_ACCESS = "false";
      assert.equal(isToolVisibleWithoutAccess("test-tool"), false);

      process.env.TEST_TOOL_VISIBLE_WITHOUT_ACCESS = "0";
      assert.equal(isToolVisibleWithoutAccess("test-tool"), false);
    });

    it("returns true when set to true, 1, or yes", () => {
      process.env.TEST_TOOL_VISIBLE_WITHOUT_ACCESS = "true";
      assert.equal(isToolVisibleWithoutAccess("test-tool"), true);

      process.env.TEST_TOOL_VISIBLE_WITHOUT_ACCESS = "1";
      assert.equal(isToolVisibleWithoutAccess("test-tool"), true);

      process.env.TEST_TOOL_VISIBLE_WITHOUT_ACCESS = "yes";
      assert.equal(isToolVisibleWithoutAccess("test-tool"), true);
    });
  });

  describe("isToolVisibleForUser", () => {
    it("shows tool to admin users regardless of visibility env var", () => {
      delete process.env.TEST_TOOL_VISIBLE_WITHOUT_ACCESS;
      assert.equal(isToolVisibleForUser("test-tool", "admin@test.com", "admin"), true);
    });

    it("shows tool if dashboard unlocked via auth_dashboard cookie", () => {
      delete process.env.TEST_TOOL_VISIBLE_WITHOUT_ACCESS;
      const cookies = {
        get: (name: string) => (name === "auth_dashboard" ? { value: "true" } : undefined),
      };
      assert.equal(isToolVisibleForUser("test-tool", "user@test.com", "user", cookies), true);
    });

    it("shows tool if tool unlocked via auth_tool_<toolId> cookie", () => {
      delete process.env.TEST_TOOL_VISIBLE_WITHOUT_ACCESS;
      const cookies = {
        get: (name: string) => (name === "auth_tool_test-tool" ? { value: "true" } : undefined),
      };
      assert.equal(isToolVisibleForUser("test-tool", "user@test.com", "user", cookies), true);
    });

    it("shows tool if user is whitelisted in ALLOWED_USERS", () => {
      delete process.env.TEST_TOOL_VISIBLE_WITHOUT_ACCESS;
      process.env.TEST_TOOL_ALLOWED_USERS = "allowed@test.com";
      assert.equal(isToolVisibleForUser("test-tool", "allowed@test.com", "user"), true);
    });

    it("HIDES tool from users without access if VISIBLE_WITHOUT_ACCESS is false/unset", () => {
      delete process.env.TEST_TOOL_VISIBLE_WITHOUT_ACCESS;
      process.env.TEST_TOOL_ALLOWED_USERS = "allowed@test.com";
      assert.equal(isToolVisibleForUser("test-tool", "blocked@test.com", "user"), false);
    });

    it("SHOWS tool to users without access if VISIBLE_WITHOUT_ACCESS is true", () => {
      process.env.TEST_TOOL_VISIBLE_WITHOUT_ACCESS = "true";
      process.env.TEST_TOOL_ALLOWED_USERS = "allowed@test.com";
      assert.equal(isToolVisibleForUser("test-tool", "blocked@test.com", "user"), true);
    });
  });
});
