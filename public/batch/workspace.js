import { available, beginPurchase, readPlan } from "./purchase.js";
const el = id => document.getElementById(id);
let items = [], account = {}, open = false, busy = false, revision = 0;
let poll, polls = 0, waiting = location.hash === "#return", failed = false;
function message(id, text) { el(id).textContent = text; }
const active = () => account.active && account.expires > Date.now();
function showAccess() {
  const state = active() ? "Active until " + new Date(account.expires).toLocaleString() :
    account.pending ? "Waiting for Waffo confirmation. Do not pay twice." :
    account.signedIn ? ({refunded:"Pass refunded.",expired:"Previous pass or checkout expired."}[account.status] || "Signed in · Free access") :
    open ? "Sign in with Google to continue automatically to Waffo." : "Paid checkout unavailable. Single SKU export is free.";
  message("account", state + (account.reference ? " Reference " + account.reference : ""));
  el("signin").hidden = !open || account.signedIn;
  el("buy").hidden = !open || active();
  el("refresh").hidden = !failed;
  const label = account.pending ? "Resume checkout · $3.99" : "Buy 7-Day Pass — $3.99";
  el("buy").querySelector("button").textContent = el("unlock").textContent = label;
  el("notice").hidden = active() || (!waiting && !account.pending && !location.hash);
  summarize();
}
async function refresh() {
  clearTimeout(poll);
  const id = ++revision;
  try {
    const plan = await readPlan();
    if (id !== revision) return;
    failed = false;
    open = available(plan);
    account = plan.access;
  } catch {
    if (id !== revision) return;
    failed = true;
    open = false;
    account = {};
  }
  showAccess();
  if (active() || account.status === "refunded") waiting = false;
  if ((account.pending || waiting) && polls++ < 36) poll = setTimeout(refresh,polls < 6 ? 1500 : 5000);
}
el("refresh").onclick = () => { polls=0; refresh(); };
window.addEventListener("focus",refresh);
window.addEventListener("pageshow", e => { if (e.persisted) refresh(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
el("buy").onsubmit = event => {
  if (!open || active()) { event.preventDefault(); return; }
  el("buy").target = items.length || el("files").disabled ? "_blank" : "_self";
  if (!account.signedIn) {
    event.preventDefault();
    beginPurchase(el("buy"));
  }
  el("notice").hidden = false;
  waiting = true;
  polls = 0;
  clearTimeout(poll);
  poll = setTimeout(refresh,2000);
};
el("signin").onclick = () => { el("notice").hidden=false; };
refresh();

function sku(text) {
  const clean = text.normalize("NFKC").trim().replace(/[^\p{L}\p{N}_-]+/gu,"-").slice(0,48);
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(clean) ? "_"+clean : clean;
}
function preview(file) {
  const image = new Image();
  const url = URL.createObjectURL(file);
  image.src = url;
  return image.decode().then(() => {
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth*image.naturalHeight>40000000)
      throw Error();
    const thumb = document.createElement("canvas");
    const ratio = 136/Math.max(image.naturalWidth,image.naturalHeight);
    thumb.width = Math.max(1,Math.round(image.naturalWidth*ratio));
    thumb.height = Math.max(1,Math.round(image.naturalHeight*ratio));
    thumb.getContext("2d").drawImage(image,0,0,thumb.width,thumb.height);
    const img = new Image();
    img.src = thumb.toDataURL();
    img.alt = "";
    return {file,img,w:image.naturalWidth,h:image.naturalHeight};
  }).finally(() => { URL.revokeObjectURL(url); image.removeAttribute("src"); });
}
function label(name,input) {
  const l = document.createElement("label");
  l.append(name,input);
  return l;
}
function rowFor(item,index) {
  const box = document.createElement("div");
  box.className = "row";
  const title = document.createElement("div");
  const name = document.createElement("strong");
  name.textContent = item.file.name;
  item.note = document.createElement("div");
  title.append(name,item.note);
  item.key = document.createElement("input");
  item.key.maxLength = 48;
  item.key.value = sku(item.file.name.replace(/\.[^.]+$/,"").replace(/[-_](?:\d{1,3}|front|back|side|cover|detail)$/i,"")) || "item-"+(index+1);
  item.key.oninput = summarize;
  item.mode = el("all").cloneNode(true);
  item.mode.removeAttribute("id");
  item.mode.value = el("all").value;
  item.mode.onchange = summarize;
  box.append(item.img,title,label("SKU",item.key),label("Edit",item.mode));
  return box;
}
el("files").onchange = async () => {
  items = [];
  el("rows").replaceChildren();
  el("editor").hidden = true;
  el("files").disabled = true;
  message("result","");
  try {
    const files = Array.from(el("files").files);
    if (!files.length) return;
    if (files.length>40 || files.reduce((n,f)=>n+f.size,0)>80000000) throw Error("Select up to 40 files and 80 MB in total.");
    for (const f of files) {
      message("error","Reading photo "+(items.length+1)+" of "+files.length+"…");
      if (!/^image\/(jpeg|png|webp)$/.test(f.type)) throw Error("Select only JPEG, PNG or WebP files.");
      const item = await preview(f).catch(()=>{ throw Error("Cannot read "+f.name+". Check the file and 40 MP limit."); });
      items.push(item);
    }
    el("rows").replaceChildren(...items.map(rowFor));
    el("editor").hidden = false;
    message("error","");
    summarize();
  } catch (e) { items=[];message("error",e.message); }
  finally { el("files").value=""; el("files").disabled=false; }
};
el("all").onchange = () => { for (const r of items) r.mode.value=el("all").value; summarize(); };
function summarize() {
  const groups = new Map();
  const changed = new Set();
  let invalid = false;
  const jobs = [];
  for (const r of items) {
    if (!r.key) continue;
    const key = sku(r.key.value);
    const lower = key.toLowerCase();
    const group = groups.get(lower) || {key,count:0};
    if (!key || key !== r.key.value.trim() || group.key !== key) invalid=true;
    groups.set(lower,group);
    const n = ++group.count;
    const mode = r.mode.value;
    const edge = Math.max(r.w,r.h);
    const side = Math.min(1600,edge);
    const width = Math.max(1,Math.round(r.w*side/edge));
    const height = Math.max(1,Math.round(r.h*side/edge));
    const square = mode === "square";
    const edit = mode !== "skip" && (edge>1600 || (square && r.w!==r.h));
    const path = edit ? key+"/"+String(n).padStart(2,"0")+(n===1?"-cover":"")+".jpg" : "";
    const result = mode==="skip" ? "Skipped" : edit ? "Changed" : "Already fits";
    if (edit) changed.add(lower);
    r.note.textContent = r.w+" × "+r.h+" · "+(path || result);
    jobs.push({file:r.file,key,mode,path,result,width,height,x:square?side:width,y:square?side:height});
  }
  const paid = changed.size>1;
  message("summary",changed.size+" SKU(s) with changes · "+jobs.filter(j=>j.path).length+" of "+items.length+" photos to export");
  message("gate", invalid ? "Use consistent capitalization and only letters, digits, dashes or underscores in SKU names." :
    !changed.size ? "No changes yet. Choose a different edit or add other photos." :
    paid && !active() ? "Multi-SKU export requires a Batch Pass. Buy once below or keep edits to one SKU for free." :
    paid ? "Batch Pass · Multi-SKU export" : "One SKU · Free export");
  el("unlock").hidden = !paid || active() || invalid || !open;
  el("download").hidden = !el("unlock").hidden;
  el("download").disabled = busy || invalid || !changed.size || (paid && !active());
  return {jobs,paid};
}
async function jpeg(j) {
  const bitmap = await createImageBitmap(j.file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width=j.x; canvas.height=j.y;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="#fff"; ctx.fillRect(0,0,j.x,j.y);
    ctx.drawImage(bitmap,Math.floor((j.x-j.width)/2),Math.floor((j.y-j.height)/2),j.width,j.height);
    const blob = await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.92));
    return new Uint8Array(await blob.arrayBuffer());
  } finally { bitmap.close(); }
}
function csv(value) {
  const text=String(value).replace(/[\r\n\t]/g," ");
  return '"' + (/^\s*[=+@-]/.test(text)?"'":"") + text.replace(/"/g,'""') + '"';
}
el("download").onclick = async () => {
  const {jobs,paid}=summarize();
  if (el("download").disabled) return;
  busy=true;
  const inputs = document.querySelectorAll("#editor input,#editor select,#files,#download");
  inputs.forEach(input=>input.disabled=true);
  try {
    message("result","Preparing files…");
    if (paid) {
      const response=await fetch("/api/batch/authorize",{method:"POST",cache:"no-store",signal:AbortSignal.timeout(10000)});
      if (!response.ok || !(await response.json()).active) {
        await refresh();
        message("result","Could not verify an active pass. Check your account or try again.");
        return;
      }
    }
    const archive = Object.create(null);
    const manifest=["Original,SKU,Edit,Status,Output"];
    for (const j of jobs) {
      if (j.path) archive[j.path]=await jpeg(j);
      manifest.push([j.file.name,j.key,j.mode,j.result,j.path].map(csv).join(","));
    }
    archive["manifest.csv"]=fflate.strToU8("\ufeff"+manifest.join("\r\n"));
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([fflate.zipSync(archive,{level:0})],{type:"application/zip"}));
    link.download="listing-photos.zip";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    message("result","ZIP ready. See manifest.csv for skipped files and edits.");
  } catch { message("result","Export failed. Check your connection, try a smaller batch or contact support."); }
  finally { inputs.forEach(input=>input.disabled=false); busy=false; summarize(); }
};
