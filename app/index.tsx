import { Redirect } from "expo-router";
import { useContext } from "react";
import { AuthStoreContext } from "@/store/auth";
import { AuthStatus } from "@/types/auth_status";
import { SavedStoreContext } from "@/store/saved";

export default function Index() {
  const { authStatus, authUser } = useContext(AuthStoreContext);
  const { saved } = useContext(SavedStoreContext);

  // Still loading auth state
  if (authStatus === AuthStatus.Pending) {
    return <Redirect href="/loading" />;
  }

  // User is logged out
  if (authStatus === AuthStatus.LoggedOut || !authUser) {
    return <Redirect href="/onboarding/step1" />;
  }

  // User is logged in but hasn't accepted GDPR
  if (!authUser.accepted_dpa || !authUser.accepted_toh) {
    return <Redirect href="/(auth)/gdpr" />;
  }

  // User is logged in but hasn't selected a chain
  if (!saved.chainUID) {
    return <Redirect href="/(auth)/select-chain" />;
  }

  // User is fully authenticated and has a chain selected
  return <Redirect href="/(auth)/(tabs)/(index)" />;
}
