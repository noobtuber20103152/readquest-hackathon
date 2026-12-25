import { router } from "expo-router";
import { useState } from "react";
import { AuthForm } from "@/components/auth-form";
import { Button, Field } from "@/components/ui";
import { useAuth } from "@/lib/auth";

export default function SignIn() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return (
    <AuthForm title="Welcome back" submit="Sign in" canSubmit={!!email.trim() && !!password} onSubmit={() => signIn(email, password)}
      footer={<><Button kind="quiet" label="Forgot your password?" onPress={() => router.push("/forgot")} style={{ marginTop: 8 }} /><Button kind="quiet" label="Create an account" onPress={() => router.replace("/sign-up")} /></>}>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" />
    </AuthForm>
  );
}
