import type { PhotoMeta } from "@/lib/rules";
import styles from "./PhotoMeasurements.module.css";

function ratio(width: number, height: number) {
  let a = width, b = height;
  while (b) [a, b] = [b, a % b];
  return `${width / a}:${height / a}`;
}

export default function PhotoMeasurements({ photos }: { photos: PhotoMeta[] }) {
  return (
    <section className={styles.results} aria-label="Image measurements">
      <strong role="status">{photos.filter(p => p.readable).length} of {photos.length} measured on this device</strong>
      <ol>
        {photos.map(({ id, name, width, height, bytes, format }, i) => (
          <li key={id}>
            <span>{i + 1}. {name}</span>
            {width && height
              ? <b>{width} × {height} px · {ratio(width, height)}</b>
              : <b>Dimensions unavailable. Choose a readable copy.</b>}
            <span>{(bytes / 1024).toFixed(2)} KB · {bytes > 0 && bytes < 1049 ? "<0.001" : (bytes / 1048576).toFixed(3)} MB</span>
            <small>{bytes.toLocaleString("en-US")} bytes · Format hint: {format}</small>
          </li>
        ))}
      </ol>
      <small>1 MB here = 1,024 KB. The format label comes from the file name or browser.</small>
    </section>
  );
}
