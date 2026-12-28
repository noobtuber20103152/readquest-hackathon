import Image from "next/image";
import { renderSVG } from "uqr";
import { LANGUAGES } from "@/lib/languages";
import { release } from "@/lib/release";
import { Copy } from "./_home/copy";
import s from "./_home/home.module.css";
import { Shelf } from "./_home/shelf";
import { Trailer } from "./_home/trailer";
import icon from "./icon.png";

/** Vercel gives the site's own address while it builds. */
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "sarvamapi.vercel.app";

/** An account with books already in it, shown to everyone on purpose. Nothing private belongs in it. */
const DEMO = { email: "readquest@demo.com", password: "readquest" };

function Download() {
  if (!release) return <span className={`${s.button} ${s.soon}`}>The Android app is coming soon</span>;
  return <a className={s.button} href="/download">Download for Android</a>;
}

export default function Home() {
  const size = release?.size ? `${Math.round(release.size / 1_000_000)} MB. ` : "";
  return (
    <>
      <header className={`${s.wrap} ${s.top}`}>
        <a className={s.brand} href="#top" id="top"><Image src={icon} width={40} height={40} alt="" />ReadQuest</a>
        <nav aria-label="Page"><a href="#how">How it works</a><a href="#install">Install</a><a href="#judges">For judges</a></nav>
      </header>
      <main>
        <Shelf>
          <h1>Read a chapter. Then play it.</h1>
          <p>Add your own book, and ReadQuest turns every chapter into eleven games made from its pages.</p>
          <div className={s.get}>
            <Download />
            <Trailer />
            <p className={s.note}>{size}Free with an account.<br />Not on iPhone yet.</p>
          </div>
        </Shelf>

        <section id="how" className={`${s.section} ${s.path}`}>
          <div className={s.wrap}>
            <h2>From your book to the last chapter</h2>
            <ol className={s.stops}>
              <li className={s.stop}><b aria-hidden="true">1</b><h3>Add a book</h3><p>Choose a PDF, Word or text file, or take photos of the pages. ReadQuest finds the chapters.</p></li>
              <li className={s.stop}><b aria-hidden="true">2</b><h3>Read it or listen</h3><p>Open the chapter as text, or have it read aloud. A summary and the key ideas are there too.</p></li>
              <li className={s.stop}><b aria-hidden="true">3</b><h3>Win its games</h3><p>Win five games to open the next chapter on your map. Win the rest for stars. You earn XP for every win.</p></li>
            </ol>
          </div>
        </section>

        <section className={`${s.section} ${s.tongues}`}>
          <div className={s.wrap}>
            <h2>An English book, played in Bengali</h2>
            <p className={s.lead}>Read, listen and play in any of these 11 languages, whatever language the book is in. The word games use your own script, with its own keys.</p>
            <ul className={s.names}>{LANGUAGES.map((l) => <li key={l.code} lang={l.code}>{l.nativeName}</li>)}</ul>
          </div>
        </section>

        <section id="install" className={s.section}>
          <div className={`${s.wrap} ${s.install}`}>
            <div>
              <h2>Put it on your Android phone</h2>
              <p className={s.lead}>ReadQuest isn’t in the Play Store yet, so your phone asks you to allow it once.</p>
              <ol className={s.steps}>
                <li>Open this page on your phone and tap Download for Android.</li>
                <li>If your browser warns you about the file type, choose to download it anyway.</li>
                <li>Open the downloaded file. If Android asks, allow your browser to install apps, then go back.</li>
                <li>Tap Install, open ReadQuest and create an account.</li>
              </ol>
              <div className={s.get}><Download /></div>
            </div>
            {release ? (
              <div className={s.scan}>
                <div role="img" aria-label="QR code for the download" dangerouslySetInnerHTML={{ __html: renderSVG(`https://${host}/download`, { border: 0, blackColor: "#1B2A4A" }) }} />
                <p>Scan this with your phone to download the app.</p>
              </div>
            ) : null}
          </div>
        </section>

        <section id="judges" className={`${s.section} ${s.judges}`}>
          <div className={s.wrap}>
            <h2>Judging ReadQuest?</h2>
            <p className={s.lead}>Install the app, choose “I already have an account” and sign in with the demo account.</p>
            <dl className={s.login}>
              <div><dt>Email</dt><dd>{DEMO.email}</dd><Copy text={DEMO.email} label="email" /></div>
              <div><dt>Password</dt><dd>{DEMO.password}</dd><Copy text={DEMO.password} label="password" /></div>
            </dl>
          </div>
        </section>
      </main>
      <footer className={s.foot}>
        <div className={s.wrap}>
          <p>Games, translations and voices are made with Sarvam AI. To make them, ReadQuest sends it your book’s text, and what you say in the voice games. ReadQuest doesn’t keep your voice recordings.</p>
          <p>AI can make mistakes, so check anything important in the book itself.</p>
        </div>
      </footer>
    </>
  );
}
