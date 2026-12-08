
import test from "node:test";
import assert from "node:assert/strict";
import { isDateKey, reportPeriod, shiftDay, summarize, compareRevenue, getReportBookings, suggestedTarget } from "../lib/reports.js";
import { dailyWorkbook } from "../lib/excel.js";
test("dates reject rollover and impossible dates",()=>{
  assert.equal(isDateKey("2026-02-30"),false); assert.equal(isDateKey("2026-13-01"),false); assert.equal(isDateKey("2028-02-29"),true); assert.equal(isDateKey("2026-02-29"),false); assert.equal(isDateKey("2026-11-25"),true); assert.equal(isDateKey(undefined),false);
  assert.equal(shiftDay("2028-03-01",-1),"2028-02-29");
});
test("week starts Saturday and compares equal elapsed days across year boundary",()=>{
  assert.deepEqual(reportPeriod("2026-11-25","week"),{start:"2026-11-21",end:"2026-11-25",previousStart:"2026-11-14",previousEnd:"2026-11-18"});
  assert.equal(reportPeriod("2026-11-21","week").start,"2026-11-21");
  assert.deepEqual(reportPeriod("2027-01-01","week"),{start:"2026-12-26",end:"2027-01-01",previousStart:"2026-12-19",previousEnd:"2026-12-25"});
});
test("month clips previous comparison to shorter month",()=>{
  assert.deepEqual(reportPeriod("2026-03-31","month"),{start:"2026-03-01",end:"2026-03-31",previousStart:"2026-02-01",previousEnd:"2026-02-28"});
  assert.equal(reportPeriod("2028-03-31","month").previousEnd,"2028-02-29");
  assert.equal(reportPeriod("2026-01-02","day").previousStart,"2026-01-01");
});
test("unattended and cancelled bookings never inflate collections",()=>{
  const rows=[{status:"confirmed",price:200,booking_attendance:{attended:true,amount_paid:"125.50"}},{status:"confirmed",price:100},{status:"cancelled",price:200,booking_attendance:{attended:true,amount_paid:200}},{status:"confirmed",price:200,booking_attendance:{attended:false,amount_paid:0}},{status:"confirmed",price:100,booking_attendance:{attended:true,amount_paid:0}}];
  assert.deepEqual(summarize(rows),{bookings:4,attended:2,cancelled:1,expected:600,collected:125.5});
  assert.equal(summarize([]).collected,0);
  assert.ok(!compareRevenue(10,0).includes("Infinity")); assert.ok(compareRevenue(50,100).includes("50"));
});
test("reports paginate beyond API page limits and propagate failures",async()=>{
  let calls=0;
  const api={from(){return this},select(){return this},gte(){return this},lte(){return this},order(){return this},async range(start,end){assert.equal(end-start,499);calls++;return {data:Array.from({length:start===0?500:1},(_,i)=>({id:start+i})),error:null}}};
  const data=await getReportBookings(api,"2026-11-01","2026-11-30"); assert.equal(data.length,501);assert.equal(data[500].id,500);assert.equal(calls,2);
  api.range=async()=>({data:null,error:{code:"error"}}); await assert.rejects(()=>getReportBookings(api,"2026-11-01","2026-11-30"));
});
test("Excel keeps phone as text, escapes XML, and treats formulas as literals",()=>{
  const b={id:"test",slot_date:"2026-11-25",slot_time:"16:00:00",patient_name:"=1+1<&",phone:"01022843275",visit_type:"kashf",price:200,duration_min:20,booking_attendance:{amount_paid:125.5,payment_method:"cash",recorded_by_name:"اختبار"}};
  const file=dailyWorkbook("2026-11-25",[b]); assert.equal(file.readUInt32LE(0),0x04034b50);
  const text=file.toString();assert.ok(text.includes('sheet name="2026-11-25"')); assert.ok(text.includes('t="inlineStr" s="0"><is><t xml:space="preserve">01022843275')); assert.ok(text.includes("=1+1&lt;&amp;")); assert.ok(!text.includes("<f>")); assert.ok(text.includes("<v>125.5</v>"));
});

test("suggested targets never exceed appointment capacity",()=>{
  assert.equal(suggestedTarget("2026-11-21","2026-11-27",60),60);
  assert.equal(suggestedTarget("2026-11-27","2026-11-27",10),null);
  assert.equal(suggestedTarget("2026-11-21","2026-11-21",2),3);
  assert.equal(suggestedTarget("2026-11-21","2026-11-21",0),null);
});
