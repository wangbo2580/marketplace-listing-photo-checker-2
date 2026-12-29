"use client";
import {useEffect,useRef,useState} from "react";
import {trackEvent} from "@/lib/track";
import "./etsy-proof.css";

type Shot={image:HTMLCanvasElement;width:number;height:number;x:number;y:number};
const shapes = [[1,1],[4,3],[4,5]];
function proof(s:Shot,number:number){
  const canvas=document.createElement("canvas");
  canvas.width=1440;canvas.height=680;
  const ctx=canvas.getContext("2d");
  if(!ctx)throw new Error("canvas");
  ctx.fillStyle="#f3f6f2";ctx.fillRect(0,0,1440,680);
  ctx.fillStyle="#133936";ctx.font="bold 32px sans-serif";
  ctx.fillText("Cover "+number+"    /    "+s.width+" × "+s.height+" px",36,52);
  ctx.font="22px sans-serif";ctx.fillText("Crop study   •   Subject at "+s.x+"% across, "+s.y+"% down   •   Dashed area appears in all three frames",36,94);
  const w=s.image.width,h=s.image.height;
  const boxes=shapes.map(([a,b])=>{
    const cw=Math.min(w,h*a/b),ch=Math.min(h,w*b/a);
    return {cw,ch,left:Math.min(w-cw,Math.max(0,w*s.x/100-cw/2)),top:Math.min(h-ch,Math.max(0,h*s.y/100-ch/2))};
  });
  const l=Math.max(...boxes.map(b=>b.left)),r=Math.min(...boxes.map(b=>b.left+b.cw));
  const t=Math.max(...boxes.map(b=>b.top)),end=Math.min(...boxes.map(b=>b.top+b.ch));
  boxes.forEach(({left,top,cw,ch},i)=>{
    const scale=420/Math.max(cw,ch),dw=cw*scale,dh=ch*scale;
    const x=240+480*i-dw/2,y=356-dh/2;
    ctx.drawImage(s.image,left,top,cw,ch,x,y,dw,dh);
    ctx.save();ctx.strokeStyle="#123734";ctx.lineWidth=6;
    const frame=()=>ctx.strokeRect(x+(l-left)*scale,y+(t-top)*scale,(r-l)*scale,(end-t)*scale);
    frame();ctx.setLineDash([10,7]);ctx.strokeStyle="#dfff8c";ctx.lineWidth=4;frame();ctx.restore();
    ctx.fillText(["Square  1:1","Landscape  4:3","Portrait  4:5"][i],32+480*i,610);
  });
  ctx.font="18px sans-serif";ctx.fillText("Simulation only. Verify in Etsy before publishing. Keep this proof separate from listing photos.",32,656);
  return canvas.toDataURL("image/jpeg",.9);
}
const paths=[
 ["Wrong first photo","Open the correct listing and compare the first image with your intended cover.","Put your chosen photo first and check the remaining order.","Reopen the listing and confirm the first photo before adjusting its thumbnail."],
 ["My adjustment disappears","Note one visible landmark in the editor and keep the original.","On Etsy.com use Adjust Thumbnail, then Apply. Complete the listing save step that matches your intended draft or live state.","Reopen the same listing. If the position changed back, record the device and time before contacting support."],
 ["Different crop in another view","Compare the same first image in all three editor views.","Move the subject toward the middle or reduce zoom. Keep edges clear in the narrowest view.","If a product edge still disappears, use a wider original and compare it again."],
 ["An older image still shows","Check which first photo appears after reopening the saved editor.","Compare the same listing and placement in a fresh window. Avoid changing anything else.","If the saved editor and fresh view agree, refresh the original view. If they still differ, document both before another edit."]
];
function Diagnosis(){
 const [idx,setIdx]=useState(-1),[done,setDone]=useState<number[]>([]);
 const path=paths[idx];
 return <section className="bench etsy-proof" id="photo-test">
  <h2>What did you see?</h2>
  <div className="ep-picks">{paths.map(([label],i)=><button type="button" key={label} aria-pressed={idx===i} onClick={()=>{
    if(i===idx)return;
    setIdx(i);setDone([]);trackEvent("task_start",{tool:"etsy_diagnosis"});trackEvent("task_complete",{tool:"etsy_diagnosis"});
  }}>{label}</button>)}</div>
  {path&&<div className="ep-steps">
    <strong role="status">{done.length} of 3 checked · {path[0]}</strong>
    {path.slice(1).map((s,k)=><label key={s}><input type="checkbox" checked={done.includes(k)} onChange={()=>setDone(old=>old.includes(k)?old.filter(j=>j!==k):[...old,k])}/>{s}</label>)}
    <a className="ep-download" href={"data:text/plain;charset=utf-8,"+encodeURIComponent([path[0],...path.slice(1).map((s,k)=>(done.includes(k)?"[x] ":"[ ] ")+s)].join("\n"))} download="thumbnail-checklist.txt" onClick={()=>trackEvent("export",{tool:"etsy_diagnosis"})}>Save checklist</a>
    <button type="button" onClick={()=>{setIdx(-1);setDone([])}}>Reset</button>
  </div>}
  <small>Your answers stay in this tab. Download before switching symptoms.</small>
 </section>
}
export default function EtsyProof({help}:{help:boolean}){
 const [shots,setShots]=useState<Shot[]>([]),[active,setActive]=useState(0);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[src,setSrc]=useState("");
 const shot=shots[active],ticket=useRef(0),finished=useRef(0);
 useEffect(()=>()=>{ticket.current++},[]);
 useEffect(()=>{
   setSrc("");if(!shot)return;
   const id=setTimeout(()=>{
     try{
       setSrc(proof(shot,active+1));
       if(finished.current!==ticket.current){
         finished.current=ticket.current;
         trackEvent("task_complete",{tool:"etsy_proof"});
       }
     }catch{
       setMessage("Preview unavailable. Try a smaller file.");
       if(finished.current!==ticket.current){
         finished.current=ticket.current;
         trackEvent("task_error",{tool:"etsy_proof",reason:"render"});
       }
     }
   },70);
   return ()=>clearTimeout(id)
 },[shot,active]);
 if(help)return <Diagnosis/>;
 async function load(files:File[]){
   if(!files.length)return;
   if(files.length>4){setMessage("Select up to four images together. Your previous selection is unchanged.");return}
   const id=++ticket.current;
   setBusy(true);setMessage("");setSrc("");setShots([]);setActive(0);
   const next:Shot[]=[];
   trackEvent("task_start",{tool:"etsy_proof"});
   for(const file of files){
     let image:ImageBitmap|undefined;
     try{
       if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>15000000)continue;
       image=await createImageBitmap(file);
       if(id!==ticket.current)return;
       const {width,height}=image;
       if(width*height>20000000||Math.max(width,height)>8192||Math.max(width,height)>8*Math.min(width,height))continue;
       const ratio=Math.min(1,1400/Math.max(width,height));
       const small=document.createElement("canvas");
       small.width=Math.max(1,Math.round(width*ratio));small.height=Math.max(1,Math.round(height*ratio));
       const ctx=small.getContext("2d");if(!ctx)continue;
       ctx.fillStyle="white";ctx.fillRect(0,0,small.width,small.height);
       ctx.drawImage(image,0,0,small.width,small.height);
       next.push({image:small,width,height,x:50,y:50});
     }catch{ /* skip unreadable input */ }finally{image?.close()}
   }
   if(id!==ticket.current)return;
   setShots(next);setBusy(false);
   if(next.length<files.length)setMessage((files.length-next.length)+" file(s) skipped. Check the limits or choose an intact JPEG, PNG or WebP.");
   if(!next.length)trackEvent("task_error",{tool:"etsy_proof",reason:"input"});
 }
 return <section className="bench etsy-proof" id="photo-test">
   <h2>Compare up to four covers</h2>
   <label className="bench-pick">{busy?"Reading…":shot?"Replace photos":"Choose photos"}
   <input type="file" multiple disabled={busy} accept="image/jpeg,image/png,image/webp" onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value="";void load(files)}}/></label>
   <small>Local only · JPEG, PNG or WebP · 15 MB and 20 MP per file · Max 8,192 px per side and 8:1 ratio</small>
   {message&&<p role="alert">{message}</p>}
   {shot&&<>
    <div className="ep-picks">{shots.map((s,i)=><button type="button" key={i} aria-pressed={i===active} onClick={()=>setActive(i)}>Cover {i+1} · {s.width} × {s.height}</button>)}</div>
    <div className="ep-ranges">{(["x","y"] as const).map(k=><label key={k}>{k==="x"?"Across":"Down"} · {shot[k]}%
      <input type="range" min="0" max="100" value={shot[k]} onChange={e=>{const v=Number(e.target.value);setShots(old=>old.map((s,i)=>i===active?{...s,[k]:v}:s))}}/></label>)}</div>
    <small>The dashed box marks what survives all three simulated crops. The frame stops at the original edge.</small>
    <div className="ep-proof">{src&&<img width="1440" height="680" src={src} alt={"Cover "+(active+1)+" in square, landscape and portrait frames"}/>}</div>
    {src&&<a className="ep-download" href={src} download={"cover-"+(active+1)+"-proof.jpg"} onClick={()=>trackEvent("export",{tool:"etsy_proof"})}>Download proof JPEG</a>}
   </>}
   {(shot||message||busy)&&<button type="button" onClick={()=>{ticket.current++;setShots([]);setActive(0);setSrc("");setMessage("");setBusy(false)}}>Clear</button>}
 </section>
}
