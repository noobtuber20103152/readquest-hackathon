"use client";
import Image from "next/image";
import { useState, type CSSProperties, type ReactNode } from "react";
import { GAMES } from "./games";
import s from "./home.module.css";

/** The eleven games as books. Taking one off the shelf opens it on the phone beside them. */
export function Shelf({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState("crossword");
  // Screens are fetched as they are opened, then stay on the page.
  const [seen, setSeen] = useState([open]);
  const game = GAMES.find((g) => g.id === open)!;
  const choose = (id: string) => {
    setOpen(id);
    setSeen((ids) => (ids.includes(id) ? ids : [...ids, id]));
  };
  return (
    <div className={s.scene}>
      <div className={s.pitch}>{children}</div>
      <fieldset className={s.books}>
        <legend className={s.hidden}>Choose a game to see it</legend>
        {GAMES.map((g, i) => (
          <label key={g.id} className={s.book} style={{ "--cloth": g.cloth, "--on": g.text, "--tall": g.height / 146, "--i": i } as CSSProperties}>
            <input type="radio" name="game" className={s.hidden} checked={g.id === open} onChange={() => choose(g.id)} />
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={g.icon} /></svg>
            <span>{g.name}</span>
          </label>
        ))}
      </fieldset>
      <p className={s.caption} aria-live="polite"><strong>{game.name}</strong> {game.goal}.</p>
      <div className={s.phone}>
        {GAMES.filter((g) => seen.includes(g.id)).map((g) => (
          <Image key={g.id} src={`/screens/${g.id}.webp`} width={585} height={1200} unoptimized preload={g.id === "crossword"} alt={g.id === open ? `${g.name} in the app. ${g.screen}.` : ""} data-open={g.id === open} />
        ))}
      </div>
      <div className={s.board} />
    </div>
  );
}
