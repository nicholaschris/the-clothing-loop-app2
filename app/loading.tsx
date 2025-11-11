import { Box } from "@/components/ui/box";
import { Image } from "@/components/ui/image";
import { Text } from "@/components/ui/text";
import { useTranslation } from "react-i18next";
import { useColorScheme } from "react-native";
import { Redirect } from "expo-router";
import { useContext, useEffect } from "react";
import { AuthStoreContext } from "@/store/auth";
import { AuthStatus } from "@/types/auth_status";
import { SavedStoreContext } from "@/store/saved";

export default function Loading() {
  const theme = useColorScheme() ?? "light";
  const { t } = useTranslation();
  const { authStatus, authUser } = useContext(AuthStoreContext);
  const { saved } = useContext(SavedStoreContext);

  // If auth status is resolved, redirect appropriately
  if (authStatus === AuthStatus.LoggedOut || (!authUser && authStatus !== AuthStatus.Pending)) {
    return <Redirect href="/onboarding/step1" />;
  }

  if (authStatus === AuthStatus.LoggedIn && authUser) {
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

  // Still pending - show loading screen
  return (
    <Box className="flex-1 flex-col items-center justify-center gap-4 bg-background-0">
      {theme == "light" ? (
        <Image
          key="logo-light"
          source={require("@/assets/images/v2_logo_black.png")}
          alt="logo"
          resizeMode="contain"
          className="h-36 w-44"
        />
      ) : (
        <Image
          key="logo-dark"
          source={require("@/assets/images/v2_logo_white.png")}
          alt="logo"
          resizeMode="contain"
          className="h-36 w-44"
        />
      )}
      <Text className="text-xl">{t("loading")}</Text>
    </Box>
  );
}
