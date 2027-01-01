"use client";
import { useState } from "react";
import styles from "./SquareCrop.module.css";
import { trackEvent } from "@/lib/track";

function PhotoSlots() {
  const [values, setValues] = useState(["", "0", ""]);
  const [slots, used, add] = values.map(Number);
  const ready = values.every(v => v.trim().length > 0);
  const valid = values.every(v => /^\d+$/.test(v) && Number(v) <= 10000)
    && slots > 0 && add > 0 && used <= slots;
  const free = slots - used;
  const extra = add - free;
  return (
    <section className={styles.box} aria-label="Photo slot planner" id="photo-slots">
      <strong>Can I add more than 10 photos?</strong>
      <p>Check your Marketplace draft. If it shows 10 slots and all are full, resizing cannot make room for an eleventh photo. Use your own draft’s numbers below.</p>
      <div className={styles.slots}>
        {["Total photo slots", "Already in draft", "Photos to add"].map((label, i) =>
          <label key={label}>{label}
            <input type="text" inputMode="numeric" value={values[i]} placeholder={["e.g. 10", "0", "e.g. 12"][i]}
              onChange={e => setValues(values.map((v, j) => i === j ? e.target.value : v))} />
          </label>
        )}
      </div>
      <output aria-live="polite" className={styles.advice}>
        {!ready ? "Enter the total slots, photos already present and new photos separately." :
          !valid ? "Use whole numbers up to 10,000. Total slots and photos to add must be positive. Already in draft cannot exceed total slots." :
          extra > 0 ? <><b>{free} open · {extra} over capacity</b><br />
            {free ? `Add up to ${free} now. ` : "Your draft is full. "}
            Keep the clearest cover and any evidence of wear. Leave out repeated angles or replace a redundant shot.</> :
          <><b>All {add} fit · {free - add} left after adding</b><br />
            If one file still fails, try it by itself in an open slot and compare it with a file you know works.</>}
      </output>
      <a href="#choosing-photos" onClick={() => trackEvent("photo_slot_help")}>Which photos should I keep?</a>
    </section>
  );
}

export default function SquareCrop() {
  const [width, setWidth] = useState("1200");
  const [height, setHeight] = useState("1600");
  const w = Number(width), h = Number(height);
  const valid = [w, h].every(n => Number.isInteger(n) && n > 0 && n <= 100000);
  const side = Math.min(w, h);
  const trim = Math.abs(w - h);
  const first = Math.floor(trim / 2);
  return (
    <>
    <a href="#photo-slots">Check how many photos will fit</a>
    <section aria-label="Square crop calculator" className={styles.box}>
      <strong>Will the whole item fit a square?</strong>
      <p>Enter the original dimensions to test a centered crop. Dark green marks the part you keep.</p>
      <div className={styles.fields}>
        <label>Width (px)<input type="number" min="1" max="100000" inputMode="numeric" value={width} onChange={e => setWidth(e.target.value)} /></label>
        <label>Height (px)<input type="number" min="1" max="100000" inputMode="numeric" value={height} onChange={e => setHeight(e.target.value)} /></label>
      </div>
      <div className={styles.diagram}>
        <svg viewBox={valid ? `0 0 ${w} ${h}` : "0 0 1 1"} width="104" height="104" aria-hidden="true">
          {valid && <>
            <rect width={w} height={h} fill="#b5d9cd" />
            <rect x={w > h ? first : 0} y={w < h ? first : 0} width={side} height={side} fill="#0c6258" />
          </>}
        </svg>
        <output aria-live="polite">
          {valid ? <>
            <b>{side} × {side} px</b><br/>
            {trim === 0 ? "No crop needed." :
              `Remove ${first} px from the ${w > h ? "left" : "top"} and ${trim - first} px from the ${w > h ? "right" : "bottom"}.`}
          </> : "Use whole numbers from 1 to 100,000 for both sides."}
        </output>
      </div>
      <a href="/?platform=facebook#checker">Preview an actual listing photo</a>
    </section>
    <PhotoSlots />
    </>
  );
}
