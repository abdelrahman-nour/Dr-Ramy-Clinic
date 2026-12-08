"use client";
import { useState, useTransition } from "react";
import { saveAttendance } from "@/app/dashboard/actions";
import Button from "@/components/ui/Button";
export default function AttendanceForm({ booking }) {
  const saved = booking.attendance;
  const [attended, setAttended] = useState(saved?.attended ?? true);
  const [amount, setAmount] = useState(String(saved?.amount_paid ?? booking.price ?? 0));
  const [method, setMethod] = useState(saved?.payment_method ?? "cash");
  const [reason, setReason] = useState("");
  const [feedback, setFeedback] = useState("");
  const [pending, start] = useTransition();
  const inputClass = "w-full min-h-12 rounded-xl border border-line px-3 bg-white";
  return <form className="border border-line rounded-2xl p-4 flex flex-col gap-3" onSubmit={e => {
    e.preventDefault(); setFeedback("");
    if (attended && amount.trim() === "") return setFeedback("اكتب المبلغ المدفوع، أو صفر لو مفيش تحصيل.");
    start(async () => { try {
      const res = await saveAttendance({ id: booking.id, attended, amount: attended ? Number(amount) : 0, method, reason: saved ? reason : "تسجيل الحضور والتحصيل", version: saved?.version ?? 0 });
      setFeedback(res.error ?? "تم حفظ الحضور والتحصيل.");
    } catch { setFeedback("تعذّر الاتصال. جرّب تاني."); } });
  }}>
    <h3 className="font-extrabold">الحضور والتحصيل</h3>
    <p className="text-sm text-muted">سجّل المبلغ المستلم فعلًا. سعر الحجز وحده لا يُحسب تحصيلًا.</p>
    <label className="font-semibold flex items-center gap-2"><input type="checkbox" checked={attended} onChange={e=>setAttended(e.target.checked)} disabled={pending} />المريض حضر</label>
    {attended && <><label className="text-sm font-bold">المبلغ المدفوع بالجنيه<input required className={inputClass} type="number" min="0" max="100000" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} disabled={pending}/></label>
      <label className="text-sm font-bold">طريقة الدفع<select className={inputClass} value={method} onChange={e=>setMethod(e.target.value)} disabled={pending}><option value="cash">نقدي</option><option value="vodafone">فودافون كاش</option><option value="instapay">إنستاباي</option></select></label></>}
    {saved && <label className="text-sm font-bold">سبب التصحيح<input className={inputClass} required minLength={3} maxLength={200} value={reason} onChange={e=>setReason(e.target.value)} disabled={pending}/></label>}
    {!attended && <p className="text-sm text-muted">إلغاء تسجيل الحضور يصحّح المحصّل إلى صفر، ولا يلغي الحجز. يُسجل التصحيح باسمك.</p>}
    <Button type="submit" disabled={pending || (!attended && !saved)}>{pending ? "جاري الحفظ..." : saved ? "حفظ التصحيح" : "تأكيد الحضور والتحصيل"}</Button>
    {feedback && <p role="status" className="text-sm font-bold">{feedback}</p>}
    {saved && <p className="text-xs text-muted">آخر تسجيل بواسطة {saved.recorded_by_name}. جميع التصحيحات محفوظة في سجل التحصيل.</p>}
  </form>;
}

