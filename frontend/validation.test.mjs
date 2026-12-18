import test from "node:test";
import assert from "node:assert/strict";
import { validate } from "./src/validate.ts";
const row = { name: "Example", phone: "+91 98765 43210" };
test("normalize and deduplicate", () =>
  assert.deepEqual(validate([row, row, { ...row, phone: "12" }], []), [
    { name: "Example", phone: "9876543210", consent: false },
  ]));
test("reject consent with incomplete evidence", () =>
  assert.equal(validate([{ ...row, consent: "yes" }], [])[0].consent, false));
test("accept documented demo permission", () =>
  assert.equal(
    validate(
      [{ ...row, consent: "yes", source: "form", timestamp: "2025-01-01" }],
      [],
    )[0].consent,
    true,
  ));
