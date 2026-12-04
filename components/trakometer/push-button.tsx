"use client";

import { Button } from "@/components/ui/button";
import { VAPID_PUBLIC_KEY } from "@/config";
import { fetching } from "@/lib/api/client";
import { getTokenUser } from "@/providers/auth/user";
import { Bell, BellOff, BellRing } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

// Same-origin path; the catch-all proxy (app/api/[...slug]/route.ts) forwards it to
// {BASE_URL}/push_subscription.php with the login token as the Authorization header.
// TODO: confirm the final URL with the backend developer.
const SUBSCRIBE_URL = "/api/pushsubscription/subscription";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function getRegistration() {
  return (
    (await navigator.serviceWorker.getRegistration("/")) ??
    (await navigator.serviceWorker.register("/sw.js", { scope: "/" }))
  );
}

export default function PushButton() {
  const [supported, setSupported] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [denied, setDenied] = useState(false);

  const refresh = useCallback(async () => {
    const ok = "serviceWorker" in navigator && "PushManager" in window;
    setSupported(ok);
    if (!ok) return;
    setDenied(Notification.permission === "denied");
    try {
      const reg = await getRegistration();
      setSubscribed(!!(await reg.pushManager.getSubscription()));
    } catch {
      /* registration failed — leave as not subscribed */
    }
  }, []);

  useEffect(() => {
    // Browser-only capability check; must run post-hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  if (!supported) return null;

  const enable = async () => {
    if (!VAPID_PUBLIC_KEY) {
      toast.error("Push key not configured (NEXT_PUBLIC_VAPID_PUBLIC_KEY).");
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setDenied(permission === "denied");
      toast.error("Notification permission was not granted.");
      return;
    }
    try {
      const reg = await getRegistration();
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });
      const json = sub.toJSON();
      console.log({ json });
      const { UserID, RoleID, DealerID, token } = await getTokenUser();
      const res = await fetching({
        url: SUBSCRIBE_URL,
        method: "POST",
        body: {
          authToken: json.keys?.auth,
          contentEncoding:
            PushManager.supportedContentEncodings?.[0] ?? "aes128gcm",
          publicKey: json.keys?.p256dh,
          endpoint: json.endpoint,
          UserID,
          RoleID,
          DealerID,
        },
        isFormdata: false,
        showLoader: false,
      });
      if (!res.ok) {
        await sub.unsubscribe();
        toast.error("Could not save push subscription.");
        return;
      }
      setSubscribed(true);
      toast.success("Push notifications enabled.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not enable push.",
      );
    }
  };

  const disable = async () => {
    try {
      const reg = await getRegistration();
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        // TODO: call the backend's remove endpoint here once it exists.
        await sub.unsubscribe();
      }
      setSubscribed(false);
      toast.success("Push notifications disabled.");
    } catch {
      toast.error("Could not disable push.");
    }
  };

  const title = denied
    ? "Notifications are blocked in browser settings"
    : subscribed
      ? "Disable Push Notification"
      : "Enable Push Notification";

  return (
    <Button
      variant="ghost"
      size="icon"
      title={title}
      aria-label={title}
      disabled={denied}
      onClick={subscribed ? disable : enable}
      className={subscribed ? "text-teal-600 dark:text-teal-400" : undefined}
    >
      {denied ? <BellOff /> : subscribed ? <BellRing /> : <Bell />}
    </Button>
  );
}
