import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { DEMO, DemoLogin } from "../_home/demo";
import home from "../_home/home.module.css";
import icon from "../icon.png";
import { Phone } from "./phone";
import s from "./try.module.css";

export const metadata: Metadata = { title: "Try ReadQuest in your browser" };

export default function Try() {
  return (
    <div className={`${home.wrap} ${s.room}`}>
      <main className={s.words}>
        <Link className={home.brand} href="/"><Image src={icon} width={40} height={40} alt="" />ReadQuest</Link>
        <h1>Try it right here</h1>
        <p>This is the real app, not a video. The demo account is filled in, so press Sign in and open a book.</p>
        <DemoLogin />
        <ul className={s.notes}>
          <li>Turn your sound on. Concept Rap, Antakshari and Spot the Lie are spoken aloud.</li>
          <li>Concept Rap and Antakshari can also hear your answers. Choose Speaking, and allow the microphone when your browser asks.</li>
          <li>Reminders only work in the Android app. <a href="/download">Download it for Android</a></li>
        </ul>
      </main>
      <Phone src={`/app/sign-in?${new URLSearchParams(DEMO)}`} />
    </div>
  );
}
