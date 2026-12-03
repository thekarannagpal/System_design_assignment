import { describe,it,expect } from "vitest";
import { nextMonthlyDate } from "../src/dates";
describe("nextMonthlyDate",()=>{
  it("clamps day 31 to February end",()=>{
    const d=nextMonthlyDate(31,new Date("2027-01-31T12:00:00Z"));
    expect(d.toISOString().slice(0,10)).toBe("2027-02-28");
  });
  it("rejects invalid day",()=>expect(()=>nextMonthlyDate(32)).toThrow());
});
