"use client";

import { useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/track";

const channels = {
  us: {label:"US listing uploader · 12 MB", limit:12},
  export: {label:"Export guide · 7 MB", limit:7},
  unsure: {label:"Unsure · aim below 7 MB", limit:7}
};
type Channel = keyof typeof channels;
type Output = {w:number; h:number; bytes:number; url?:string; original?:number};
const note = (bytes:number) => bytes.toLocaleString("en-US")+" bytes";
const scopes = [
  ["one","One file fails","Retry a working photo in the same draft. If it succeeds, open the affected original locally and compare its dimensions and bytes. Try a fresh JPEG of that file alone."],
  ["many","Several files fail","Save the draft. Try one previously successful image alone in a spare slot. If that fails too, check service status and test the same file in another browser before editing the full set."],
  ["transfer","Phone or web transfer fails","Save a local copy you have permission to use. Try Upload from computer in the same draft. If that succeeds, check the sharing link or mobile transfer instead of changing the dimensions."],
  ["save","Photos disappear after saving","Keep the originals. Reopen the same draft and check the photo order and available slots. Save one distinct picture and reopen again before repeating the transfer."]
];
export default function EbayDesk({diagnose}:{diagnose:boolean}){
  const [channel,setChannel]=useState<Channel>("us");
  const [scope,setScope]=useState("");
  const [size,setSize]=useState(1600);
  const [file,setFile]=useState<File>();
  const [out,setOut]=useState<Output>();
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const revision=useRef(0);
  const link=useRef("");
  function release(){
    ++revision.current;
    if(link.current) URL.revokeObjectURL(link.current);
    link.current="";
  }
  useEffect(()=>()=>release(),[]);
  function reset(){
    release();setOut(undefined);setMessage("");setBusy(false);
  }
  const limit=channels[channel].limit*1000000;
  const selected=scopes.find(s=>s[0]===scope);
  async function inspect(input:File){
    reset();setFile(input);
    const id=revision.current;
    const tool=diagnose?"ebay_upload":"ebay_resize";
    if(!/^(image\/(jpeg|png|webp))$/.test(input.type)||!input.size||input.size>25000000){
      setMessage("Choose a nonempty JPEG, PNG or WebP up to 25 MB. For a larger file, save a smaller copy in your photo editor first.");return;
    }
    setBusy(true);trackEvent("task_start",{tool});
    let image:ImageBitmap|undefined;
    try{
      image=await createImageBitmap(input);
      if(revision.current!==id)return;
      const w=image.width,h=image.height,long=Math.max(w,h);
      if(w*h>24000000||long>8192)throw Error("size");
      let result:Output={w,h,bytes:input.size};
      if(!diagnose&&long>=500){
        const scale=Math.min(size/long,1);
        const canvas=document.createElement("canvas");
        canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
        const ctx=canvas.getContext("2d");
        if(!ctx)throw Error("memory");
        ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.imageSmoothingQuality="high";
        ctx.drawImage(image,0,0,canvas.width,canvas.height);
        let blob:Blob|null=null;
        for(const quality of [.92,.84,.76,.68]){
          blob=await new Promise<Blob|null>(done=>canvas.toBlob(done,"image/jpeg",quality));
          if(revision.current!==id)return;
          if(blob&&blob.size<limit)break;
        }
        if(!blob||blob.size>=limit)throw Error("bytes");
        link.current=URL.createObjectURL(blob);
        result={w:canvas.width,h:canvas.height,bytes:blob.size,url:link.current,original:input.size};
      }
      setOut(result);trackEvent("task_complete",{tool});
    }catch(e){
      if(id!==revision.current)return;
      const reason=e instanceof Error&&["size","bytes","memory"].includes(e.message)?e.message:"decode";
      setMessage(reason==="size"?"Use a source up to 24 megapixels and 8,192 pixels per edge.":reason==="bytes"?"Try a smaller long edge or save a lighter copy.":"Cannot read this image. Reopen the original and choose a different JPEG, PNG or WebP.");
      trackEvent("task_error",{tool,reason});
    }finally{image?.close();if(id===revision.current)setBusy(false);}
  }
  return <section className="bench ebay-desk" id="photo-test" aria-label={diagnose?"Upload diagnosis":"Image resizer"}>
    <h2>{diagnose?"Which step is failing?":"Make a listing JPEG"}</h2>
    {diagnose&&<div className="eb-choices">{scopes.map(([key,label])=>
      <button type="button" key={key} aria-pressed={key===scope} onClick={()=>setScope(key)}>{label}</button>)}</div>}
    <div aria-live="polite">{selected&&<div className="eb-result"><strong>{selected[1]}</strong><p>{selected[2]}</p>
      {scope==="many"&&<a href="https://www.ebay.com/sts" target="_blank" rel="noreferrer">Check eBay system status ↗</a>}</div>}</div>
    <div className="eb-controls">
      <label>Upload guidance<select value={channel} disabled={busy} onChange={e=>{setChannel(e.target.value as Channel);if(!diagnose)reset();}}>
        {Object.entries(channels).map(([k,c])=><option key={k} value={k}>{c.label}</option>)}
      </select></label>
      {!diagnose&&<label>Maximum long edge<select value={size} disabled={busy} onChange={e=>{setSize(Number(e.target.value));reset();}}>
        {[1600,2000,2400,1200,800].map(n=><option key={n} value={n}>{n} px</option>)}
      </select></label>}
    </div>
    <label className="bench-pick">{diagnose?"Check a file (optional)":file?"Choose another photo":"Choose a photo"}
      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void inspect(f);}} />
    </label>
    <small>Local only · JPEG, PNG or WebP · Up to 25 MB, 24 MP and 8,192 px per edge</small>
    {!diagnose&&file&&!busy&&!out&&!message&&<button type="button" className="btn-primary" onClick={()=>void inspect(file)}>Resize selected photo</button>}
    <div aria-live="polite">
      {busy&&<p>Reading photo…</p>}
      {message&&<p role="alert">{message}</p>}
      {out&&<div className="eb-result">
        {out.url&&<img src={out.url} alt="Resized JPEG preview" />}
        <strong>{out.url?"JPEG copy":"Source"} · {out.w} × {out.h} px · {note(out.bytes)}</strong>
        {out.original&&<p>Original · {note(out.original)}{out.bytes>=out.original?" · This JPEG is no smaller in bytes. Keep your original if suitable.":""}</p>}
        <p>{Math.max(out.w,out.h)<500?"Below 500 px. Use a larger original.":Math.min(out.w,out.h)<500?"Longest edge clears 500 px. The short edge is below the 500 × 500 guidance.":"Both edges reach 500 px."}</p>
        <p>{out.bytes>limit?"Above":out.bytes===limit?"Exactly at":"Within"} the selected {channels[channel].limit} MB target. {channel==="unsure"?"Confirm the limit in your editor.":""}</p>
        {out.url&&<a className="btn-primary" href={out.url} download="ebay-listing.jpg" onClick={()=>trackEvent("export",{tool:"ebay_resize"})}>Download JPEG</a>}
        {diagnose&&out.bytes>limit&&<a href="/ebay-image-resizer/">Make a smaller copy</a>}
      </div>}
    </div>
    {(file||scope)&&<button className="bench-clear" type="button" onClick={()=>{reset();setFile(undefined);setScope("");}}>Clear and start over</button>}
  </section>;
}
