import { Copy } from "./copy";
import s from "./home.module.css";

/** An account with books already in it, shown to everyone on purpose. Nothing private belongs in it. */
export const DEMO = { email: "readquest@demo.com", password: "readquest" };

export function DemoLogin() {
  return (
    <dl className={s.login}>
      <div><dt>Email</dt><dd>{DEMO.email}</dd><Copy text={DEMO.email} label="email" /></div>
      <div><dt>Password</dt><dd>{DEMO.password}</dd><Copy text={DEMO.password} label="password" /></div>
    </dl>
  );
}
