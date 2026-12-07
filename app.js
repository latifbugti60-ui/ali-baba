(() => {
const c=window.APP_CONFIG||{}, $=id=>document.getElementById(id);
const configured= c.SUPABASE_URL?.startsWith("https://") && c.SUPABASE_ANON_KEY && !c.SUPABASE_ANON_KEY.includes("PASTE_");
if(!configured){$("setup").classList.remove("hidden");$("auth").classList.add("hidden");return;}
const db=window.supabase.createClient(c.SUPABASE_URL,c.SUPABASE_ANON_KEY);
let user=null, currentEntry=null;
const isAdmin=()=>user && user.email?.toLowerCase()===String(c.ADMIN_EMAIL).toLowerCase();
const msg=(id,t)=>{$(id).textContent=t;$(id).classList.remove("hidden");};
function paymentDetails(){$("paydetails").textContent=`Account name: ${c.EASYPaisa_ACCOUNT_NAME||"Not configured"} | Account number: ${c.EASYPaisa_ACCOUNT_NUMBER||"Not configured"} | Fee: Rs. ${c.SERVICE_FEE_PKR||50}`;}
async function refresh(){
 const {data,error}=await db.from("vehicle_entries").select("*").order("created_at",{ascending:false});
 if(error){$("myrecords").textContent="Could not load entries. Check database setup and permissions.";return;}
 const mine=(data||[]).filter(x=>x.user_id===user.id);
 $("myrecords").innerHTML=mine.length?mine.map(x=>`<div class="item"><b>${esc(x.vehicle_plate)}</b> · ${esc(x.full_name)}<div class="small">Token: ${esc(x.token_number)} · ${new Date(x.created_at).toLocaleString()}</div><span class="status ${x.status}">${x.status}</span> <span class="small">Payment: ${esc(x.transaction_id||"Not submitted")}</span></div>`).join(""):"No entries yet.";
 if(isAdmin()){ $("admin").classList.remove("hidden"); const {data:all,error:e}=await db.from("vehicle_entries").select("*").order("created_at",{ascending:false}); $("adminrecords").innerHTML=e?"Unable to load admin records. Check admin RLS policy.":(all||[]).map(x=>`<div class="item"><b>${esc(x.vehicle_plate)}</b> · ${esc(x.full_name)} · ${esc(x.email)}<div class="small">Token: ${esc(x.token_number)} · Phone: ${esc(x.phone)} · Txn: ${esc(x.transaction_id||"None")} · ${new Date(x.created_at).toLocaleString()}</div><span class="status ${x.status}">${x.status}</span><div class="row" style="margin-top:8px"><button data-action="approve" data-id="${x.id}">Approve</button><button class="danger" data-action="reject" data-id="${x.id}">Reject</button></div></div>`).join("")||"No entries yet."; }
}
function esc(s){return String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));}
async function sync(){const {data:{session}}=await db.auth.getSession();user=session?.user||null;
 $("auth").classList.toggle("hidden",!!user);$("app").classList.toggle("hidden",!user);$("logout").classList.toggle("hidden",!user);$("who").textContent=user?.email||"";
 if(user){paymentDetails();await refresh();}}
$("sendlink").onclick=async()=>{const email=$("email").value.trim();if(!email)return msg("authmsg","Enter your email address.");const {error}=await db.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin}});msg("authmsg",error?error.message:"Secure login link sent. Check your email inbox.");};
$("logout").onclick=async()=>{await db.auth.signOut();location.reload();};
$("create").onclick=async()=>{if(!user)return;const v={vehicle_plate:$("plate").value.trim(),token_number:$("token").value.trim(),full_name:$("fullname").value.trim(),phone:$("phone").value.trim(),email:user.email,status:"PENDING",fee_pkr:Number(c.SERVICE_FEE_PKR)||50};
 if(!v.vehicle_plate||!v.token_number||!v.full_name||!v.phone)return msg("entrymsg","Please complete all fields.");
 const {data,error}=await db.from("vehicle_entries").insert(v).select().single();if(error)return msg("entrymsg","Could not save entry: "+error.message);
 currentEntry=data.id;msg("entrymsg","Entry created. Send the exact fee to the displayed Easypaisa account, then submit your transaction ID below. Entry is not approved yet.");$("paySubmit").disabled=false;await refresh();};
$("paySubmit").onclick=async()=>{if(!currentEntry)return msg("paymsg","Create a vehicle entry first.");const txn=$("txn").value.trim(),sender=$("sender").value.trim();if(!txn||!sender)return msg("paymsg","Enter transaction ID and sender name.");
 const {error}=await db.from("vehicle_entries").update({transaction_id:txn,sender_name:sender,payment_submitted_at:new Date().toISOString()}).eq("id",currentEntry);
 if(error)return msg("paymsg","Could not submit payment reference: "+error.message);msg("paymsg","Payment reference submitted. Status remains PENDING until admin verifies the actual payment.");$("paySubmit").disabled=true;await refresh();};
$("adminrecords").onclick=async e=>{const b=e.target.closest("button[data-action]");if(!b||!isAdmin())return;const status=b.dataset.action==="approve"?"APPROVED":"REJECTED";const {error}=await db.from("vehicle_entries").update({status,reviewed_at:new Date().toISOString()}).eq("id",b.dataset.id);if(error)alert("Action failed: "+error.message);else await refresh();};
db.auth.onAuthStateChange(()=>setTimeout(sync,0));sync();
})();