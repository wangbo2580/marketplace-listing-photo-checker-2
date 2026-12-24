"use client";

import { useEffect, useRef, useState } from "react";
import { checkListing, presetFor, RULEBOOK_VERSION, type PhotoMeta } from "@/lib/rules";
import "./cover.css";

type Props = {
  source: string;
  meta: PhotoMeta;
  photos: PhotoMeta[];
  emit: (name: string, context: string) => void;
};

const aspects = { "3:4": [3,4], "1:1": [1,1], "4:3": [4,3], "5:4": [5,4], "4:5": [4,5] };
type Ratio = keyof typeof aspects;
type Mode = "keep" | "pad" | "crop";

export default function CoverReview({source,meta,photos,emit}: Props) {
  const ebay = source === "ebay";
  const etsy = source === "etsy";
  const target = ebay ? "poshmark" : source;
  const [open,setOpen] = useState(!ebay);
  const [ratio,setRatio] = useState<Ratio>(etsy || source === "facebook" ? "1:1" : "3:4");
  const [mode,setMode] = useState<Mode>("keep");
  const [offset,setOffset] = useState(50);
  const [protect,setProtect] = useState(80);
  const [position,setPosition] = useState({x:50,y:50});
  const [ack,setAck] = useState(false);
  const [download,setDownload] = useState("");
  const [verified,setVerified] = useState("");
  const [err,setErr] = useState("");
  const [busy,setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const revision = useRef(0);
  const shown = useRef(false);
  const eligible = ["ebay","poshmark","etsy","facebook"].includes(source) && meta.readable;
  const isPortrait = target === "poshmark";
  const [a,b]=aspects[ratio];
  const w=meta.width || 1, h=meta.height || 1;
  const cropUnits=Math.floor(Math.min(w/a,h/b));
  const padUnits=Math.ceil(Math.max(w/a,h/b));
  const cw=cropUnits*a,ch=cropUnits*b;
  const x=Math.round((w-cw)*offset/100), y=Math.round((h-ch)*offset/100);
  const cut = x>0 || y>0 || cw<w || ch<h;
  // Position is relative to the remaining space, keeping the box inside the image.
  const left = (100-protect)*position.x/100;
  const top = (100-protect)*position.y/100;
  const risk = x*100>w*left || y*100>h*top ||
    (x+cw)*100<w*(left+protect) || (y+ch)*100<h*(top+protect);
  const width=mode==="pad"?padUnits*a:cw;
  const height=mode==="pad"?padUnits*b:ch;

  useEffect(()=>{
    if(!eligible || !ref.current) return;
    const observer=new IntersectionObserver(([entry])=>{
      if(entry.isIntersecting && !shown.current) {
        shown.current=true;
        emit(ebay?"compare_shown":"preview_shown",target);
        observer.disconnect();
      }
    });
    observer.observe(ref.current);
    return ()=>observer.disconnect();
  },[eligible,ebay,target,emit]);
  useEffect(()=>()=>{revision.current++},[]);
  useEffect(()=>()=>{if(download) URL.revokeObjectURL(download)},[download]);
  if(!eligible) return null;

  const needsAck = mode==="pad" || (mode==="crop" && cut);
  const invalidate=()=>{revision.current++;setBusy(false);setDownload("");setVerified("");setErr("");setAck(false)};
  const decide=(choice:Mode)=>{
    invalidate();setMode(choice);emit("cover_decided",target+"_"+choice);
  };
  const renderCopy=async()=>{
    if(mode==="keep" || busy || (needsAck && !ack))return;
    const request=++revision.current;
    setBusy(true);setErr("");
    try {
      if(width<1 || height<1 || width*height>24000000 || Math.max(width,height)>8192)
        throw new Error("This copy is too large or too small for a safe local export. Choose a different original.");
      const image=new Image();
      image.src=meta.url;
      await image.decode();
      if(request!==revision.current)return;
      const canvas=document.createElement("canvas");
      canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext("2d");
      if(!ctx)throw new Error();
      ctx.fillStyle="#fff";ctx.fillRect(0,0,width,height);
      if(mode==="pad")ctx.drawImage(image,Math.floor((width-w)/2),Math.floor((height-h)/2),w,h);
      else ctx.drawImage(image,x,y,cw,ch,0,0,cw,ch);
      const file=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",0.94));
      canvas.width=canvas.height=0;
      if(!file || file.type!=="image/jpeg") throw new Error();
      if(request!==revision.current)return;
      const url=URL.createObjectURL(file);
      try {
        const test=new Image();test.src=url;await test.decode();
        if(test.naturalWidth!==width || test.naturalHeight!==height)throw new Error();
        if(request!==revision.current){URL.revokeObjectURL(url);return}
        const copy = {...meta, width, height, bytes:file.size, mime:file.type, format:"JPEG", url};
        const checked = checkListing(presetFor(target), [copy, ...photos.slice(1)]);
        const warnings = checked.rows.filter(r => (!r.photoId || r.photoId === copy.id) && r.verdict !== "pass");
        setVerified("Copy checked · " + Math.ceil(file.size/1024) + " KB · " +
          (warnings.length ? warnings.map(r => r.rule.label + " (" + r.verdict + ")").join(", ") : "No technical issues found."));
        setDownload(url);emit("export_ready",target+"_"+mode);
      }catch(error){URL.revokeObjectURL(url);throw error}
    }catch(error){
      if(request===revision.current)setErr(error instanceof Error && error.message.startsWith("This copy")?error.message:"The copy could not be made on this device. Try a smaller original.");
    }finally{if(request===revision.current)setBusy(false)}
  };
  const report=checkListing(presetFor(target),photos);
  const issues=report.rows.filter(r=>r.verdict==="fail"||r.verdict==="review");
  return <div className="cover-review" data-clarity-mask="true" ref={ref}>
    {ebay && <button type="button" className="btn-secondary" aria-expanded={open} onClick={()=>{
      if(!open) emit("compare_selected",target);
      setOpen(!open)
    }}>{open?"Close Poshmark comparison":"Preview on Poshmark"}</button>}
    {open && <>
      <h3>{ebay?"eBay → Poshmark":etsy?"Etsy thumbnail preview":isPortrait?"Poshmark cover":"Facebook Marketplace thumbnail"}</h3>
      {ebay && <p>Your eBay report stays below. Poshmark checks the same {photos.length} photo(s).
        {issues.length ? " Check: "+Array.from(new Set(issues.map(r=>r.rule.label))).join(", ")+".":" No technical blockers detected."}</p>}
      {ebay && <details><summary>Poshmark checks by photo · {RULEBOOK_VERSION}</summary>
        {photos.map((photo,index)=><div key={photo.id}><strong>{index === 0 ? "Cover" : "Photo " + (index+1)} · {photo.name}</strong>
          <ul>{report.rows.filter(r=> r.photoId===photo.id || (!r.photoId && index===0)).map(r=>
            <li key={r.key}>{r.rule.label} · {r.verdict} · {r.counting}</li>)}</ul>
        </div>)}
      </details>}
      {isPortrait && <p><a href="https://blog.poshmark.com/2026/03/25/your-guide-to-portrait-photos/" target="_blank" rel="noreferrer">Poshmark portrait guide</a> · Checked {RULEBOOK_VERSION.split(".")[0]}</p>}
      {etsy && <p><a href="/photo-requirements/etsy/#thumbnail-crop" target="_blank" rel="noreferrer">Etsy framing guide</a> · Use these shapes to test your framing.</p>}
      <p>{isPortrait?"Compare the original with a 3:4 portrait display. Existing listings can keep their covers.":"Try common display shapes. Actual crops vary by placement."} Simulated preview only.</p>
      {!isPortrait && <label>Preview ratio <select value={ratio} onChange={e=>{invalidate();setRatio(e.target.value as Ratio)}}>
        {Object.keys(aspects).map(r=><option key={r}>{r}</option>)}</select></label>}
      <div className="cover-pair">
        <figure><div style={{width:Math.min(190,220*w/h)+"px",aspectRatio:w+"/"+h}} className="cover-base">
          <img alt="Original cover" src={meta.url}/>
          <span className="protect-zone" style={{left:left+"%",top:top+"%",width:protect+"%",height:protect+"%"}}/>
        </div><figcaption>Original · {w} × {h}</figcaption></figure>
        <figure><div style={{aspectRatio:a+"/"+b}} className="cover-base">
          <img alt="Preview on the target platform" src={meta.url} style={{objectFit:mode==="pad"?"contain":"cover",objectPosition:mode==="pad"?"center":offset+"% "+offset+"%"}}/>
        </div><figcaption>{mode==="pad"?"Padded copy":"Display simulation"} · {ratio}</figcaption></figure>
      </div>
      <label>Protected area (dashed box) · {protect}%
        <input type="range" min={20} max={100} value={protect} onChange={e=>{invalidate();setProtect(+e.target.value)}}/>
      </label>
      <details>
        <summary>Move the box over the product or label</summary>
        {(["x","y"] as const).map(axis => (
          <label key={axis}>{axis==="x"?"Horizontal":"Vertical"} position · {position[axis]}%
            <input type="range" min={0} max={100} disabled={protect===100}
              value={position[axis]} onChange={e=>{
                invalidate();
                setPosition({...position,[axis]:Number(e.target.value)});
              }}/>
          </label>
        ))}
      </details>
      {mode==="crop" && cut && <label>Crop position · {offset}%
        <input type="range" min={0} max={100} value={offset} onChange={e=>{invalidate();setOffset(+e.target.value)}}/>
      </label>}
      <p role="status">{mode==="pad"?"All edges kept on a white canvas.":!cut?"The aspect ratio already matches.":(risk?"The crop crosses the protected area. ":"The protected area fits. ")+
        "Cropping would remove "+(w-cw)+" px across and "+(h-ch)+" px vertically."}</p>
      <div className="cover-actions">{(["keep","pad","crop"]as const).map(opt=>
        <button key={opt} type="button" aria-pressed={mode===opt} onClick={()=>decide(opt)}>{{keep:"Keep original",pad:"Add padding",crop:"Crop"}[opt]}</button>)}</div>
      {mode==="keep"?<p>Original retained. No changes to your other photos.</p>:<>
        {needsAck && <label><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/> {mode==="pad"?"I’ll check that white borders are allowed for this listing.":"I checked the edges and want this crop."}</label>}
        {["GIF","WEBP","AVIF","PNG"].includes(meta.format.toUpperCase()) && <p>A JPEG keeps one still frame only. Use a static original if your file is animated.</p>}
        {verified && <p role="status">{verified}</p>}
        <p>{width} × {height} px · JPEG on white · Made on this device. Your original stays intact.</p>
        {download && (!needsAck || ack)?<a className="btn-primary" href={download} download={target+"-cover-"+mode+".jpg"} onClick={()=>emit("export",target+"_"+mode)}>Download cover free</a>:
          <button type="button" className="btn-primary" disabled={busy||needsAck&&!ack} onClick={renderCopy}>{busy?"Preparing…":"Prepare free copy"}</button>}
        {err && <p role="alert">{err}</p>}
      </>}
    </>}
  </div>
}
