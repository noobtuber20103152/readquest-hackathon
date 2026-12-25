import { router } from "expo-router";
import { useState } from "react";
import { AuthForm } from "@/components/auth-form";
import { Button, Field } from "@/components/ui";
import { useAuth } from "@/lib/auth";

export default function SignUp() {
  const { signUp } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return (
    <AuthForm title="Create your account" submit="Create account" canSubmit={!!name.trim() && !!email.trim() && password.length >= 6} onSubmit={() => signUp(name, email, password)}
      footer={<Button kind="quiet" label="I already have an account" onPress={() => router.replace("/sign-in")} style={{ marginTop: 8 }} />}>
      <Field label="Name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" maxLength={60} />
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      <Field label="Password (at least 6 characters)" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
    </AuthForm>
  );
}
