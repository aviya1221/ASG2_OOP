import { describe, expect, it, vi } from "vitest";
import { sheetCells, type SheetRow } from "../src/attendance/AttendanceSheet.ts";
import { claimText, claimTitle, countText, needsNumbers, progressText } from "../src/attendance/attendanceText.ts";
import { numberFaces } from "../src/attendance/numberedPhoto.ts";

vi.mock("write-excel-file/browser", () => ({ default: vi.fn() }));
vi.mock("../src/lib/supabase.ts", () => ({ supabase: {} }));

describe("sheetCells", () => {
  const ROW: SheetRow = {
    studentId: "s1",
    email: "dana@example.com",
    name: "=דנה",
    attendance: "present",
    decidedBy: "photo_number",
    confirmed: true,
    changedByTeacher: false,
    claimNumber: 32,
    claimStatus: "pending",
    claimContested: false,
    flagged: true,
  };

  it("TC-028 gives the columns of REQ-19 as text", () => {
    const [cells] = sheetCells([ROW]);
    expect(cells).toEqual(["dana@example.com", "=דנה", "נוכח", "מספר בתמונה", "בחירת מספר שנדחתה בקורס"]);
  });

  it("TC-021 names every result and every way it was decided", () => {
    const cells = sheetCells([
      { ...ROW, attendance: "absent", decidedBy: null, flagged: false },
      { ...ROW, attendance: "present", decidedBy: "confirmation" },
      { ...ROW, attendance: "present", decidedBy: "teacher" },
      { ...ROW, attendance: "pending", decidedBy: null },
      { ...ROW, attendance: "no_photo", decidedBy: null },
    ]);
    expect(cells.map((row) => row.slice(2, 4))).toEqual([
      ["לא נוכח", ""],
      ["נוכח", "אישור עצמי"],
      ["נוכח", "החלטת המרצה"],
      ["ממתין", ""],
      ["לא צולם", ""],
    ]);
  });
});

describe("numberFaces", () => {
  it("TC-011 puts a number on every face, from left to right", () => {
    const numbers = numberFaces([
      [300, 0, 40, 40],
      [10, 0, 40, 40],
      [150, 0, 40, 40],
    ]);
    expect(numbers.map((item) => [item.number, item.faceNo])).toEqual([
      [1, 1],
      [2, 2],
      [3, 0],
    ]);
    expect(numbers[0]).toEqual({ number: 1, photoNo: 0, faceNo: 1, box: [10, 0, 40, 40] });
    expect(numberFaces([])).toEqual([]);
  });
});

describe("needsNumbers", () => {
  it("TC-010 asks for numbers from one confirmation too many, or more than 5% too many faces", () => {
    expect(needsNumbers(41, 41)).toBe(false);
    expect(needsNumbers(42, 41)).toBe(true);
    expect(needsNumbers(40, 42)).toBe(false);
    expect(needsNumbers(40, 43)).toBe(true);
    expect(needsNumbers(0, 5)).toBe(false);
  });

  it("tells the teacher when the photo has too many faces", () => {
    expect(countText(38, 41)).toBe("38 סטודנטים אישרו, אבל בתמונה נמצאו 41 פרצופים, יותר מ־5% מעל מספר המאשרים. כל מי שאישר צריך לבחור את המספר שלו בתמונת הכיתה.");
  });
});

describe("countText", () => {
  it("TC-010 says that every student who confirmed is present when no more confirmed than the faces", () => {
    expect(countText(40, 42)).toBe("40 סטודנטים אישרו, ובתמונה נמצאו 42 פרצופים. כל מי שאישר מסומן נוכח.");
    expect(countText(1, 1)).toBe("סטודנט אחד אישר, ובתמונה נמצא פרצוף אחד. כל מי שאישר מסומן נוכח.");
  });

  it("TC-010 asks every student who confirmed to pick a number when more confirmed than the faces", () => {
    expect(countText(42, 41)).toBe("42 סטודנטים אישרו, אבל בתמונה נמצאו רק 41 פרצופים. כל מי שאישר צריך לבחור את המספר שלו בתמונת הכיתה.");
    expect(countText(2, 1)).toBe("2 סטודנטים אישרו, אבל בתמונה נמצא רק פרצוף אחד. כל מי שאישר צריך לבחור את המספר שלו בתמונת הכיתה.");
    expect(countText(1, 0)).toBe("סטודנט אחד אישר, אבל בתמונה לא נמצא אף פרצוף. כל מי שאישר צריך לבחור את המספר שלו בתמונת הכיתה.");
  });

  it("TC-010 says when no student confirmed, also while the minutes run", () => {
    expect(countText(0, 41)).toBe("אף סטודנט לא אישר. בתמונה נמצאו 41 פרצופים.");
    expect(progressText(0, 41)).toBe("עוד אף סטודנט לא אישר. בתמונה נמצאו 41 פרצופים.");
    expect(progressText(12, 41)).toBe("עד עכשיו 12 סטודנטים אישרו. בתמונה נמצאו 41 פרצופים.");
  });
});

describe("claimText", () => {
  it("TC-019 tells the student where their pick stands", () => {
    expect(claimText({ number: 21, status: "pending", contested: false })).toBe("נקלט");
    expect(claimText({ number: 21, status: "pending", contested: true })).toBe("הועבר למרצה להמשך טיפול");
    expect(claimText({ number: null, status: "pending", contested: false })).toBe("ממתין להחלטת המרצה");
    expect(claimText({ number: 21, status: "approved", contested: false })).toBe("אושר");
    expect(claimText({ number: 21, status: "rejected", contested: false })).toBe("נדחה");
  });

  it("TC-019 names the pick, or the request of a student who is not in the photo", () => {
    expect(claimTitle({ number: 21, status: "pending", contested: false })).toBe("בחרת את מספר 21");
    expect(claimTitle({ number: null, status: "pending", contested: false })).toBe("ביקשת לסמן שאינך מופיע בתמונה");
  });
});
