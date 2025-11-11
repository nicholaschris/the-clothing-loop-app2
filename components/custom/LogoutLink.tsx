import { useTranslation } from "react-i18next";
import { Button, ButtonText } from "../ui/button";
import { SavedStoreContext } from "@/store/saved";
import axios from "@/api/axios";
import { logout } from "@/api/login";
import { AuthStoreContext } from "@/store/auth";
import { Box } from "../ui/box";
import { Alert, Platform } from "react-native";
import { OneSignalStoreContext } from "@/store/onesignal";
import { OneSignal } from "react-native-onesignal";
import { ChatStoreContext } from "@/store/chat";
import { router } from "expo-router";
import { useContext } from "react";

export default function LogoutLink() {
  const { t } = useTranslation();
  const { reset: resetSaved } = useContext(SavedStoreContext);
  const { isLoggedIn, setIsLoggedIn } = useContext(OneSignalStoreContext);
  const { resetAuth } = useContext(AuthStoreContext);
  const { reset: resetChat } = useContext(ChatStoreContext);

  function openLogoutDialog() {
    console.log("LogoutLink: openLogoutDialog called");
    
    if (Platform.OS === "web") {
      // Use browser's confirm dialog on web
      const confirmed = window.confirm(
        `${t("logout")}\n\n${t("areYouSureYouWantToLogout")}`
      );
      if (confirmed) {
        console.log("LogoutLink: logout confirmed");
        onLogout();
      }
    } else {
      // Use React Native Alert on mobile
      Alert.alert(t("logout"), t("areYouSureYouWantToLogout"), [
        {
          text: t("logout"),
          style: "destructive",
          onPress() {
            console.log("LogoutLink: logout confirmed");
            onLogout();
          },
        },
        {
          text: t("cancel"),
          style: "cancel",
        },
      ]);
    }
  }

  function onLogout() {
    console.log("LogoutLink: onLogout called");
    
    // Clear auth state immediately
    axios.defaults.auth = undefined;
    resetSaved();
    resetAuth();
    resetChat();

    if (isLoggedIn) {
      OneSignal.logout();
      setIsLoggedIn(false);
    }

    // Call logout API in background (don't wait for it)
    logout().catch((err) => {
      console.error("Logout API error (non-critical):", err);
    });

    console.log("LogoutLink: logout complete, auth state cleared");
    // The auth state change will trigger redirect via app/index.tsx or app/loading.tsx
  }

  return (
    <Box className="p-6">
      <Button
        onPress={() => {
          console.log("LogoutLink: Button pressed!");
          openLogoutDialog();
        }}
        size="xl"
        action="negative"
        className="grow"
      >
        <ButtonText>{t("logout")}</ButtonText>
      </Button>
    </Box>
  );
}
