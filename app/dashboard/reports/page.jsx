import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cairoNow } from "@/lib/slots";
import { isDateKey, reportPeriod, shiftDay, getReportBookings, summarize, compareRevenue, suggestedTarget } from "@/lib/reports";
import DashboardHeader from "@/components/dashboard/DashboardHeader";
export const metadata={title:"التقارير والإيرادات",robots:{index:false,follow:false}};
export default async function ReportsPage({searchParams}) {
  const supabase=await createClient();
  const {data:auth}=await supabase.auth.getClaims();
  if(!auth?.claims) redirect("/login");
  const {data:staff}=await supabase.from("staff").select("name,shift").eq("user_id",auth.claims.sub).maybeSingle();
  if(!staff) return <main className="p-8">هذا الحساب غير مسجّل كموظف.</main>;
  const params=await searchParams, today=cairoNow().date;
  const day=isDateKey(params.day)&&params.day<=today ? params.day : today;
  const mode=["day","week","month"].includes(params.period)?params.period:"week";
  const p=reportPeriod(day,mode);
  let rows=[],error="";
  try { rows=await getReportBookings(supabase,p.previousStart,p.end); } catch(e) { error=e.message; }
  const current=rows.filter(b=>b.slot_date>=p.start), previous=rows.filter(b=>b.slot_date<=p.previousEnd);
  const now=summarize(current), before=summarize(previous);
  const daily=[];
  for(let d=p.start;d<=p.end;d=shiftDay(d,1)) daily.push({day:d,...summarize(current.filter(b=>b.slot_date===d))});
  const target=suggestedTarget(p.start,p.end,before.attended);
  const labels={day:"اليوم",week:"الأسبوع من السبت",month:"الشهر"};
  const cards=[["الحجوزات",now.bookings],["الحضور المسجّل",now.attended],["المحصّل فعليًا",now.collected+" جنيه"],["قيمة الحجوزات المتوقعة",now.expected+" جنيه"],["الحجوزات الملغاة",now.cancelled]];
  return <div className="min-h-screen"><DashboardHeader staff={staff}/><main className="max-w-290 mx-auto px-4 py-7 flex flex-col gap-6">
    <div><Link href={`/dashboard?day=${day}`} className="font-bold text-primary">الرجوع لحجوزات اليوم</Link><h1 className="text-3xl font-extrabold mt-3">التقارير والإيرادات</h1><p className="text-muted mt-2">التقارير حسب تاريخ الزيارة، والتحصيل حسب المبلغ الذي سجّلته السكرتارية. الحجوزات القديمة ليست حضورًا تلقائيًا.</p></div>
    <form className="flex flex-wrap items-end gap-3">
      <label className="font-bold text-sm">التاريخ<input className="block border border-line rounded-xl min-h-12 px-3 bg-white" type="date" name="day" required max={today} defaultValue={day}/></label>
      <label className="font-bold text-sm">الفترة<select className="block border border-line rounded-xl min-h-12 px-3 bg-white" name="period" defaultValue={mode}>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <button className="min-h-12 bg-primary text-white rounded-xl px-5 font-bold">عرض التقرير</button>
      <a className="min-h-12 inline-flex items-center bg-white border border-line rounded-xl px-4 font-bold text-primary" href={`/dashboard/export?day=${day}`}>تنزيل Excel للحضور يوم {day}</a>
    </form>
    {error ? <p role="alert" className="p-5 bg-danger-soft text-danger rounded-2xl">{error}</p> : <>
    <p className="text-sm font-bold">الفترة {p.start} إلى {p.end} · المقارنة {p.previousStart} إلى {p.previousEnd}</p>
    <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">{cards.map(([label,value])=><div className="bg-white border border-line p-5 rounded-2xl" key={label}><p className="text-muted text-sm">{label}</p><p className="font-extrabold text-xl text-primary mt-2">{value}</p></div>)}</div>
    <section className="bg-white border border-line rounded-2xl p-5 flex flex-col gap-2"><h2 className="font-extrabold text-lg">مقارنة الأداء</h2><p>{compareRevenue(now.collected,before.collected)}</p><p className="text-sm text-muted">حضور الفترة السابقة: {before.attended} · المحصّل: {before.collected} جنيه. المقارنة لنفس الأيام المنقضية، ومع الشهور الأقصر حتى آخر يوم متاح.</p>
      {target !== null ? <p className="font-bold text-primary">هدف استرشادي بسيط للفترة: {target} زيارة مسجّلة — حققت {now.attended}. {now.attended>=target ? "وصلت للهدف." : "متبقي "+(target-now.attended)+" زيارة."}</p> : <p className="text-muted text-sm">نجمع بيانات الفترة الأولى قبل اقتراح هدف مبني على الأداء.</p>}
    </section>
    <section className="overflow-x-auto bg-white rounded-2xl border border-line"><table className="w-full text-right min-w-160"><caption className="text-right p-5 font-extrabold">تفاصيل الأيام وتنزيل الملفات</caption><thead className="bg-primary-soft"><tr>{["التاريخ","الحجوزات","الحضور","المحصّل","الملغاة","الملف"].map(h=><th className="p-3" key={h}>{h}</th>)}</tr></thead><tbody>{daily.map(d=><tr key={d.day} className="border-t border-line"><td className="p-3"><Link href={`/dashboard?day=${d.day}`} className="text-primary underline">{d.day}</Link></td><td className="p-3">{d.bookings}</td><td className="p-3">{d.attended}</td><td className="p-3">{d.collected} جنيه</td><td className="p-3">{d.cancelled}</td><td className="p-3"><a href={`/dashboard/export?day=${d.day}`} className="text-primary font-bold underline">Excel</a></td></tr>)}</tbody></table></section>
    <p className="text-xs text-muted">الهدف اقتراح للمقارنة، وليس التزامًا علاجيًا أو ماليًا. الأرقام لا تشمل المصروفات أو صافي الربح.</p>
    </>}
  </main></div>;
}

