import { Redirect } from "expo-router";

/** The daily quest is part of Home now. This keeps older links working. */
export default function Quest() {
  return <Redirect href="/" />;
}
