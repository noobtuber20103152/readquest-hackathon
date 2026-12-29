"use client";
import { useRef, useState } from "react";
import s from "./home.module.css";

const VIDEO = "https://drive.google.com/file/d/1M4VZqgNXsjO0KxG_pDYPXLFae-G592W3";

/** Plays the trailer over the page. Without JavaScript it is a link to the video. */
export function Trailer() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <a className={`${s.button} ${s.watch}`} href={`${VIDEO}/view`} target="_blank" rel="noreferrer" onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        setOpen(true);
        dialog.current?.showModal();
      }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.14v13.72L19 12z" /></svg>
        <span>Watch the trailer<small>See what we built, and why</small></span>
      </a>
      {/* A click on the dark area around the box lands on the dialog itself. */}
      <dialog ref={dialog} className={s.trailer} aria-labelledby="trailer" onClose={() => setOpen(false)} onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}>
        <div>
          <div className={s.trailerTop}>
            <h2 id="trailer">What ReadQuest does, and why we built it</h2>
            <button type="button" onClick={() => dialog.current?.close()}>Close</button>
          </div>
          {/* Added only while open, so closing stops the sound and visitors who don't watch load nothing from Google. */}
          {open ? <iframe src={`${VIDEO}/preview`} title="ReadQuest trailer" allow="autoplay; fullscreen" allowFullScreen /> : null}
          <p>If the video doesn’t load, <a href={`${VIDEO}/view`} target="_blank" rel="noreferrer">open it in Google Drive</a>.</p>
        </div>
      </dialog>
    </>
  );
}
