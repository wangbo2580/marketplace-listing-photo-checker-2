"use client";
import { useState } from "react";
import styles from "./SquareCrop.module.css";

export default function SquareCrop() {
  const [width, setWidth] = useState("1200");
  const [height, setHeight] = useState("1600");
  const w = Number(width), h = Number(height);
  const valid = [w, h].every(n => Number.isInteger(n) && n > 0 && n <= 100000);
  const side = Math.min(w, h);
  const trim = Math.abs(w - h);
  const first = Math.floor(trim / 2);
  return (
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
  );
}
