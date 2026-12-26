"use client";

import { useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/track";

type Shot = { url: string; width: number; height: number; suffix: string };
type Size = Pick<Shot, "width" | "height">;

function pixelReport({ width, height }: Size) {
  const longest = Math.max(width, height);
  const difference = longest - 500;
  return (
    <div className="bench-report">
      <strong>{longest} px · {difference < 0 ? "Below minimum" : difference === 0 ? "Meets minimum exactly" : "Meets minimum"}</strong>
      <p>{width} × {height} pixels. {difference < 0
        ? `Short by ${-difference} px. Try the original before cropping.`
        : difference === 0 ? "There is no margin for trimming the longest edge." : `${difference} px above the 500 px threshold. This checks the longest side only.`}</p>
      {difference >= 0 && Math.min(width,height) < 500 && <p>Short edge below 500 px. The uploader guide suggests at least 500 × 500. Use a larger source if available.</p>}
      <p>{longest >= 1600 ? "Long edge reaches 1,600 px. Check detail at full size." : "A longer edge around 1,600 px is a quality target, separate from the minimum."}</p>
    </div>
  );
}

function CoverOptions({ shot }: { shot: Shot }) {
  const { width, height, url } = shot;
  const [focus, setFocus] = useState(50);
  const [copies, setCopies] = useState<string[]>([]);
  const [error,setError] = useState(false);
  const unit = Math.floor(Math.min(width / 3, height / 4));
  const pad = Math.ceil(Math.max(width / 3, height / 4));
  const w = unit * 3, h = unit * 4;
  const x = Math.round((width - w) * focus / 100), y = Math.round((height - h) * focus / 100);
  const tooLarge = pad * 4 > 8192 || 12 * pad * pad > 16000000;
  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];
    setCopies([]);
    setError(false);
    const image = new Image();
    image.src = url;
    async function render() {
      await image.decode();
      for (const padded of [true, false]) {
        if (cancelled) return;
        if ((padded && tooLarge) || (!padded && !unit)) { urls.push(""); continue; }
        const canvas = document.createElement("canvas");
        canvas.width = padded ? 3 * pad : w;
        canvas.height = padded ? 4 * pad : h;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw Error();
        ctx.fillStyle = "white";
        ctx.fillRect(0,0,canvas.width,canvas.height);
        if (padded) ctx.drawImage(image, Math.floor((canvas.width-width)/2), Math.floor((canvas.height-height)/2));
        else ctx.drawImage(image, x, y, w, h, 0, 0, w, h);
        const blob = await new Promise<Blob | null>(done => canvas.toBlob(done,"image/jpeg",0.94));
        canvas.width = 0;
        if (cancelled) return;
        if (!blob) throw Error();
        urls.push(URL.createObjectURL(blob));
      }
      setCopies(urls);
    }
    const timer = setTimeout(() => { render().catch(() => { if (!cancelled) setError(true); }); },120);
    return () => { cancelled = true; clearTimeout(timer); urls.forEach(s => { if(s) URL.revokeObjectURL(s); }); };
  }, [url, w, h, x, y, width, height, pad, unit, tooLarge]);
  return <>
    <div className="bench-options">
      {[
        { name: "Original", src:url, dim:[width,height], file:"original."+shot.suffix, note:"Unchanged file" },
        { name: "Add padding", src:copies[0], dim:[3*pad,4*pad], file:"padded.jpg", note:tooLarge ? "Canvas too large. Try a smaller source." : "Full frame on white" },
        { name: "Crop", src:copies[1], dim:[w,h], file:"crop.jpg", note:unit ? `Trim L ${x} · R ${width-w-x} · T ${y} · B ${height-h-y} px` : "Too small for a 3:4 crop" },
      ].map(({ name, src, dim, file, note }) => (
        <section key={name}>
          <h3>{name}</h3>
          {src ? <img src={src} alt={name+" preview of your photo"} /> : <div className="bench-blank" />}
          <strong>{dim.join(" × ")} px</strong>
          <small>{note}</small>
          {src && <a href={src} download={"poshmark-"+file} onClick={()=>trackEvent("export",{mode:name})}>Download {name === "Original" ? "original" : name === "Crop" ? "crop" : "padded JPEG"}</a>}
        </section>
      ))}
    </div>
    {unit > 0 && (width > w || height > h) && <label className="bench-focus">Crop position · {focus}% from {width-w >= height-h ? "left" : "top"}
      <input type="range" min="0" max="100" value={focus} onChange={e=>setFocus(Number(e.target.value))} />
      <small>Move toward the edge you want to keep. L / R / T / B show pixels removed from left, right, top and bottom.</small>
    </label>}
    {error && <p role="alert">Could not prepare both copies. Choose a smaller JPEG or PNG and try again.</p>}
  </>;
}

export default function PhotoBench({ portrait }: { portrait: boolean }) {
  const [shot,setShot] = useState<Shot>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [dims,setDims] = useState(["",""]);
  const revision = useRef(0);
  const valid = dims.every(v => /^[1-9]\d{0,5}$/.test(v));
  useEffect(()=>()=>{ if (shot) URL.revokeObjectURL(shot.url); },[shot]);
  useEffect(()=>()=>{ revision.current++; },[]);
  function clear() {
    revision.current++;
    setShot(undefined); setBusy(false); setDims(["",""]); setError("");
  }
  async function load(file:File) {
    clear();
    const id = revision.current;
    if (!["image/png","image/webp","image/jpeg"].includes(file.type) || file.size > 20000000) {
      setError("Choose a JPEG, PNG or WebP up to 20 MB."); return;
    }
    setBusy(true);
    const url=URL.createObjectURL(file);
    try {
      const image=new Image();
      image.src=url;
      await image.decode();
      if (revision.current!==id) { URL.revokeObjectURL(url); return; }
      const width=image.naturalWidth, height=image.naturalHeight;
      if (!width || !height || width*height>16000000 || Math.max(width,height)>8192) {
        throw Error("Use a smaller source up to 16 megapixels and 8,192 px per edge.");
      }
      setShot({width,height,url,suffix:file.type.split("/")[1]});
      trackEvent("task_start");
      trackEvent("task_complete");
    } catch (err) {
      URL.revokeObjectURL(url);
      if (id===revision.current) setError(err instanceof Error && err.message.startsWith("Use a smaller") ? err.message : "Cannot read this image. Try a different JPEG, PNG or WebP.");
    } finally { if (revision.current===id) setBusy(false); }
  }
  return <div id="photo-test" className="bench">
    <h2>{portrait ? "Compare three versions of your cover" : "Measure a photo or enter its dimensions"}</h2>
    <label className="bench-pick">
      Choose a photo
      <input type="file" accept="image/jpeg,image/webp,image/png" onChange={e=>{
        const file=e.target.files?.[0]; e.target.value=""; if (file) void load(file);
      }}/>
    </label>
    <p className="bench-hint">Local only · JPEG, PNG or WebP · 20 MB, 16 MP and 8,192 px per edge max</p>
    {!portrait && !shot && !busy && <div className="bench-inputs">
      {["Width (px)","Height (px)"].map((label,i)=><label key={label}>{label}
        <input type="text" inputMode="numeric" maxLength={6} placeholder={i ? "400" : "500"} value={dims[i]} onChange={e=>{
          const next = [...dims]; next[i]=e.target.value; setDims(next);setError("");
        }}/>
      </label>)}
    </div>}
    <div aria-live="polite">
      {busy && <p>Reading photo…</p>}
      {error && <p role="alert">{error}</p>}
      {shot && portrait && <CoverOptions key={shot.url} shot={shot} />}
      {!portrait && (shot ? pixelReport(shot) : valid ? pixelReport({width:+dims[0],height:+dims[1]}) :
        dims.some(Boolean) && <p>Enter both dimensions as whole numbers from 1 to 999999.</p>)}
    </div>
    {(busy||error||shot||dims.some(Boolean)) && <button className="bench-clear" type="button" onClick={clear}>Clear and start over</button>}
  </div>;
}
