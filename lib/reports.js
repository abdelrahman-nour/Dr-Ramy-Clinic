export function isDateKey(value) {
  if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T12:00:00Z");
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0,10) === value;
}
export function shiftDay(day, count) {
  const date = new Date(day + "T12:00:00Z"); date.setUTCDate(date.getUTCDate()+count);
  return date.toISOString().slice(0,10);
}
export function reportPeriod(day, mode="week") {
  if (!isDateKey(day)) throw new Error("Invalid date");
  const date = new Date(day+"T12:00:00Z");
  let start=day, previousStart=shiftDay(day,-1), previousEnd=previousStart;
  if (mode === "week") {
    const offset=(date.getUTCDay()+1)%7;
    start=shiftDay(day,-offset); previousStart=shiftDay(start,-7); previousEnd=shiftDay(day,-7);
  } else if (mode === "month") {
    start=day.slice(0,7)+"-01";
    const priorLast=shiftDay(start,-1);
    previousStart=priorLast.slice(0,7)+"-01";
    previousEnd=shiftDay(previousStart,Math.min(date.getUTCDate(),Number(priorLast.slice(-2)))-1);
  } else if (mode !== "day") throw new Error("Invalid period");
  return {start,end:day,previousStart,previousEnd};
}
export async function getReportBookings(supabase,start,end) {
  const all=[];
  for (let offset=0;;offset+=500) {
    const {data,error}=await supabase.from("bookings")
      .select("id, slot_date, slot_time, patient_name, phone, visit_type, booked_type, price, duration_min, note, status, source, created_by_name, created_at, booking_attendance(*)")
      .gte("slot_date",start).lte("slot_date",end).order("slot_date").order("slot_time").order("id").range(offset,offset+499);
    if(error) throw new Error("تعذّر تحميل التقرير. تأكد من الاتصال وتطبيق تحديث قاعدة البيانات 010.");
    all.push(...data);
    if(data.length<500) return all;
  }
}
export function summarize(rows) {
  const active=rows.filter(b=>b.status === "confirmed");
  const attended=active.filter(b=>b.booking_attendance?.attended);
  return { bookings:active.length, attended:attended.length, cancelled:rows.length-active.length,
    expected:active.reduce((sum,b)=>sum+Number(b.price??0),0),
    collected:Math.round(attended.reduce((sum,b)=>sum+Number(b.booking_attendance.amount_paid??0),0)*100)/100 };
}
export function compareRevenue(current,previous) {
  if(previous===0) return current>0 ? "فيه تحصيل مسجّل لأول مرة في الفترة دي" : "لسه مفيش تحصيل مسجّل للمقارنة";
  const percent=Math.round((current-previous)/previous*100);
  return percent===0 ? "نفس المحصّل في الفترة السابقة" : percent>0 ? "المحصّل زاد "+percent+"٪ عن نفس الفترة السابقة" : "المحصّل قل "+Math.abs(percent)+"٪ عن نفس الفترة السابقة";
}


export function suggestedTarget(start,end,previousAttendance) {
  if(previousAttendance<=0) return null;
  let capacity=0;
  for(let day=start;day<=end;day=shiftDay(day,1)) {
    if(new Date(day+"T12:00:00Z").getUTCDay()!==5) capacity+=10;
  }
  return capacity>0 ? Math.min(previousAttendance+1,capacity) : null;
}
