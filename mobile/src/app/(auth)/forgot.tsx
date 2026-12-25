import { useState } from "react";
import { AuthForm } from "@/components/auth-form";
import { Field } from "@/components/ui";
import { useAuth } from "@/lib/auth";

export default function Forgot() {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState("");
  return (
    <AuthForm title="Reset your password" intro="Enter your email and we'll send you a link to choose a new password." submit="Send link" google={false} canSubmit={!!email.trim()}
      onSubmit={async () => { await resetPassword(email); return "If that email has an account, a reset link is on its way."; }}>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
    </AuthForm>
  );
}
