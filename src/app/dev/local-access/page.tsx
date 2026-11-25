"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { FOLDDER_DEV_PASSCODE } from "@/lib/dev-local-access";

function isLocalHost(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

export default function LocalAccessPage() {
  const [message, setMessage] = useState("Preparando acceso local…");

  useEffect(() => {
    if (process.env.NODE_ENV === "production") {
      setMessage("Este acceso no está disponible en producción.");
      return;
    }
    if (!isLocalHost(window.location.hostname)) {
      setMessage("Solo funciona en localhost.");
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const next = params.get("next") || "/spaces";
    void signIn("dev-local", {
      passcode: FOLDDER_DEV_PASSCODE,
      callbackUrl: next,
      redirect: true,
    }).catch(() => {
      setMessage("No se ha podido entrar. Reinicia el servidor local e inténtalo de nuevo.");
    });
  }, []);

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#080808", color: "#f5f5f5", fontFamily: "Helvetica, Arial, sans-serif" }}>
      <p>{message}</p>
    </main>
  );
}
