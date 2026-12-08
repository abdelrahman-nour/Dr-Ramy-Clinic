import { createClient } from "@/lib/supabase/server";
import { cairoNow } from "@/lib/slots";
import { isDateKey, getReportBookings } from "@/lib/reports";
import { dailyWorkbook } from "@/lib/excel";
export const runtime="nodejs";
export async function GET(request) {
  const headers={"Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff"};
  const supabase=await createClient();
  const {data:auth}=await supabase.auth.getClaims();
  if(!auth?.claims) return Response.json({error:"سجّل الدخول أولًا"},{status:401,headers});
  const {data:staff,error}=await supabase.from("staff").select("user_id").eq("user_id",auth.claims.sub).maybeSingle();
  if(error || !staff) return Response.json({error:"غير مسموح"},{status:403,headers});
  const day=new URL(request.url).searchParams.get("day");
  if(!isDateKey(day)||day>cairoNow().date) return Response.json({error:"اختار تاريخًا صحيحًا لا يتجاوز اليوم"},{status:400,headers});
  try {
    const all=await getReportBookings(supabase,day,day);
    const rows=all.filter(b=>b.status==="confirmed"&&b.booking_attendance?.attended);
    return new Response(new Uint8Array(dailyWorkbook(day,rows)),{headers:{...headers,"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":'attachment; filename="clinic-'+day+'.xlsx"'}});
  } catch { return Response.json({error:"تعذّر تجهيز الملف. راجع تحديث قاعدة البيانات وحاول مجددًا."},{status:503,headers}); }
}

