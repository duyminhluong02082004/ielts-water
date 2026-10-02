import { Redirect, Stack } from "expo-router";
import { useAccount } from "../../lib/account";

export default function AuthLayout() {
  const { state } = useAccount();
  // Already signed in (e.g. the session cookie is still valid): go to the app.
  if (state.status === "signed-in") return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
