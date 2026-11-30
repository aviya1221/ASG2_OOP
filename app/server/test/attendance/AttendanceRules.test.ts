import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AttendanceRules } from "../../src/attendance/AttendanceRules.ts";

describe("AttendanceRules.needsNumbers", () => {
  const rules = new AttendanceRules();

  it("TC-010 asks for numbers when more students confirmed than there are faces, even by one", () => {
    assert.equal(rules.needsNumbers(40, 41), false, "fewer confirmations, within 5%");
    assert.equal(rules.needsNumbers(41, 41), false, "as many as the faces");
    assert.equal(rules.needsNumbers(42, 41), true, "one more than the faces");
    assert.equal(rules.needsNumbers(0, 0), false, "no one confirmed");
    assert.equal(rules.needsNumbers(1, 0), true, "a photo with no face");
  });

  it("TC-010 asks for numbers when the faces are more than 5% above the confirmations", () => {
    assert.equal(rules.needsNumbers(40, 42), false, "exactly 5% more faces");
    assert.equal(rules.needsNumbers(40, 43), true, "more than 5% more faces");
    assert.equal(rules.needsNumbers(10, 11), true, "one face too many in a small class");
    assert.equal(rules.needsNumbers(0, 5), false, "no one confirmed, so no one can pick");
  });
});
