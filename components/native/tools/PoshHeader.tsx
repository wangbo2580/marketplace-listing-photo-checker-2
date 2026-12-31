"use client";

import { useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/track";
import styles from "./PoshHeader.module.css";

const advice = {
  own: "Check the item against your original. Show its current wear and get permission from anyone else pictured.",
  brand: "Use your own shot of the actual item. Even a brand’s reuse license may leave Poshmark’s own photo rule unresolved.",
  unknown: "Leave it out. Recover the original from your camera roll or retake the photo before publishing.",
};

function event(name: string) {
  trackEvent(name, { mode: "poshmark_header" });
}

export default function PoshHeader() {
  const [source, setSource] = useState<keyof typeof advice | "">("");
  const [picture, setPicture] = useState<ImageBitmap>();
  const [position, setPosition] = useState(50);
  const [message, setMessage] = useState("");
  const [url, setUrl] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const sequence = useRef(0);

  useEffect(() => () => { sequence.current++; }, []);
  useEffect(() => () => picture?.close(), [picture]);

  function clear() {
    sequence.current++;
    setPicture(undefined);
    setPosition(50);
    setMessage("");
    setUrl("");
  }

  function fail(reason: string) {
    setMessage(reason);
    event("posh_header_error");
  }

  async function select(file: File) {
    clear();
    const token = sequence.current;
    event("task_start");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 20 * 1024 ** 2) {
      fail("Choose a JPEG, PNG or WebP file up to 20 MB.");
      return;
    }
    setMessage("Reading your image…");
    try {
      const image = await createImageBitmap(file);
      if (token !== sequence.current) return image.close();
      if (image.width < 320 || image.height < 160 || image.width * image.height > 40000000) {
        image.close();
        fail("Choose an original at least 320 × 160 px and up to 40 megapixels.");
        return;
      }
      setPicture(image);
      setMessage("");
    } catch {
      if (token === sequence.current) fail("Unable to read this picture. Try exporting a fresh JPEG and choose it again.");
    }
  }

  const width = picture?.width ?? 0;
  const height = picture?.height ?? 0;
  const keep = Math.min(Math.floor(width / 2), height);
  const size = Math.min(keep, 1080);
  const horizontal = width - 2 * keep > height - keep;
  const completed = useRef(0);

  useEffect(() => {
    if (!picture || !canvas.current) return;
    const node = canvas.current;
    const ctx = node.getContext("2d");
    const token = sequence.current;
    let active = true;
    let link = "";
    const error = () => fail("Could not prepare a JPEG. Try a smaller image or another browser.");
    if (!ctx) return error();
    const left = Math.round((width - 2 * keep) * position / 100);
    const top = Math.round((height - keep) * position / 100);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, node.width, node.height);
    ctx.drawImage(picture, left, top, 2 * keep, keep, 0, 0, node.width, node.height);
    node.toBlob(blob => {
      if (!active || token !== sequence.current) return;
      if (!blob) return error();
      link = URL.createObjectURL(blob);
      setUrl(link);
      setMessage("");
      if (completed.current !== token) {
        event("task_complete");
        completed.current = token;
      }
    }, "image/jpeg", 0.93);
    return () => {
      active = false;
      if (link) URL.revokeObjectURL(link);
    };
  }, [picture, position, width, height, keep]);

  return (
    <div className={styles.panel}>
      <label htmlFor="posh-source">Can I use this photo on Poshmark?</label>
      <select id="posh-source" value={source} onChange={e => setSource(e.target.value as typeof source)}>
        <option value="">Choose the photo source</option>
        <option value="own">I took the photo</option>
        <option value="brand">Brand, stock site or another seller</option>
        <option value="unknown">I’m unsure who took it</option>
      </select>
      <p role="status">{source && advice[source]} <a href="#stock-photos">Stock photo guidance</a> · <a href="#image-search">Search by image</a></p>
      <details id="header-tool">
        <summary>Crop a 2:1 Poshmark closet header</summary>
        <p>For your profile banner only. Choose a JPEG, PNG or WebP up to 20 MB and 40 megapixels. Editing stays on this device.</p>
        <label htmlFor="posh-banner">Choose your header photo</label>
        <input id="posh-banner" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void select(file);
        }} />
        <div role="status">{message}</div>
        {picture && <>
          <p>Original {width} × {height} px · Kept {2 * keep} × {keep} px · JPEG {2 * size} × {size} px</p>
          <canvas ref={canvas} width={2 * size} height={size} aria-label="Closet header preview" />
          {(width !== 2 * keep || height !== keep) && <>
            <label htmlFor="posh-offset">{horizontal ? "Move crop from left to right" : "Move crop from top to bottom"}</label>
            <input id="posh-offset" type="range" value={position} onChange={e => {
              setUrl("");
              setPosition(Number(e.target.value));
            }} />
          </>}
          {url && <a className="btn-primary" href={url} download="poshmark-closet-header.jpg" onClick={() => event("export")}>Download header JPEG</a>}
          <button type="button" onClick={clear}>Clear photo</button>
        </>}
      </details>
    </div>
  );
}
