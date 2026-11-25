"use client";

import React, { useEffect, useRef, useState } from "react";
import { Aperture, AudioLines, Box, Clapperboard, LayoutGrid, MapPin, Menu, MoreHorizontal, User, X } from "lucide-react";

const iconProps = { size: 16, strokeWidth: 1.5, "aria-hidden": true as const };

export function CineGlyph({ name }: { name: "menu" | "close" | "more" | "home" | "eye" | "user" | "place" | "box" | "wave" | "grid" }) {
  if (name === "menu") return <Menu {...iconProps} />;
  if (name === "close") return <X {...iconProps} />;
  if (name === "more") return <MoreHorizontal {...iconProps} />;
  if (name === "home") return <Clapperboard {...iconProps} />;
  if (name === "eye") return <Aperture {...iconProps} />;
  if (name === "user") return <User {...iconProps} />;
  if (name === "place") return <MapPin {...iconProps} />;
  if (name === "box") return <Box {...iconProps} />;
  if (name === "wave") return <AudioLines {...iconProps} />;
  return <LayoutGrid {...iconProps} />;
}

export function CineIconButton({
  label,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" {...props} className="cine-icon" aria-label={label} title={label}>
      {children}
    </button>
  );
}

export function CineMenu({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  return (
    <div className="cine-menu" ref={ref}>
      <button type="button" className="cine-icon" aria-label={label} title={label} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <CineGlyph name="more" />
      </button>
      {open ? (
        <div className="menu" role="menu" onClick={() => setOpen(false)}>
          {children}
        </div>
      ) : null}
    </div>
  );
}

export function CineModal({
  label,
  role = "dialog",
  children,
}: {
  label: string;
  role?: "dialog" | "alertdialog";
  children: React.ReactNode;
}) {
  return (
    <div className="dialog" role={role} aria-label={label}>
      <article>{children}</article>
    </div>
  );
}

export function CineProgress({ children }: { children: React.ReactNode }) {
  return <p className="cine-progress" role="status">{children}</p>;
}
