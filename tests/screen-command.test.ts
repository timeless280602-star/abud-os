import {describe,it,expect} from "vitest";
import {screenCommand} from "../src/screen-command";
describe("screen command local routing",()=>{
  it("routes the reported voice command",()=>expect(screenCommand("Lu bisa screen record gak? 5 detik aja gak usah lama-lama")).toEqual({kind:"start",seconds:5}));
  it("handles Indonesian number words",()=>expect(screenCommand("Bud, rekam layar lima detik")).toEqual({kind:"start",seconds:5}));
  it("handles English and minutes",()=>expect(screenCommand("record my screen for 2 minutes")).toEqual({kind:"start",seconds:120}));
  it("rejects out of range durations",()=>expect(screenCommand("rekam layar 3 menit")).toEqual({kind:"invalid"}));
  it("handles stop",()=>expect(screenCommand("stop screen recording")).toEqual({kind:"stop"}));
  it("ignores explanation and negative commands",()=>{expect(screenCommand("apa itu screen record?")).toBeNull();expect(screenCommand("jangan rekam layar 5 detik")).toBeNull();expect(screenCommand("cara screen record 5 detik")).toBeNull();});
  it("ignores non commands",()=>expect(screenCommand("screenshot desktop 5 detik")).toBeNull());
});
