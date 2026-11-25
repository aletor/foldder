"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Aperture,
  AudioLines,
  Box,
  CheckSquare,
  Clapperboard,
  LayoutGrid,
  MapPin,
  Menu,
  MoreHorizontal,
  Search,
  User,
  X,
} from "lucide-react";

const iconProps = { size: 16, strokeWidth: 1.5, "aria-hidden": true as const };

export function CineGlyph({
  name,
}: {
  name: "menu" | "close" | "more" | "home" | "eye" | "user" | "place" | "box" | "wave" | "grid" | "search" | "select" | "density";
}) {
  if (name === "menu") return <Menu {...iconProps} />;
  if (name === "close") return <X {...iconProps} />;
  if (name === "more") return <MoreHorizontal {...iconProps} />;
  if (name === "home") return <Clapperboard {...iconProps} />;
  if (name === "eye") return <Aperture {...iconProps} />;
  if (name === "user") return <User {...iconProps} />;
  if (name === "place") return <MapPin {...iconProps} />;
  if (name === "box") return <Box {...iconProps} />;
  if (name === "wave") return <AudioLines {...iconProps} />;
  if (name === "search") return <Search {...iconProps} />;
  if (name === "select") return <CheckSquare {...iconProps} />;
  if (name === "density") return <LayoutGrid {...iconProps} />;
  return <LayoutGrid {...iconProps} />;
}

export function CineIconButton({
  label,
  pressed,
  children,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; pressed?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={["cine-icon", pressed ? "on" : "", className].filter(Boolean).join(" ")}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
    >
      {children}
    </button>
  );
}

export function CineMenu({
  label,
  children,
  primary = false,
}: {
  label: string;
  children: React.ReactNode;
  primary?: boolean;
}) {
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
      <button
        type="button"
        className={primary ? "primary" : "cine-icon"}
        aria-label={label}
        title={label}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {primary ? label : <CineGlyph name="more" />}
      </button>
      {open ? (
        <div className="menu" role="menu" onClick={() => setOpen(false)}>
          {children}
        </div>
      ) : null}
    </div>
  );
}

export function CineToolbar({ children }: { children: React.ReactNode }) {
  return <div className="cine-toolbar">{children}</div>;
}

export function CineField({
  label,
  children,
  className,
}: {
  label?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={["cine-field", className].filter(Boolean).join(" ")}>
      {label ? <span>{label}</span> : null}
      {children}
    </label>
  );
}

export function CineEmpty({
  title,
  lead,
  action,
  secondary,
}: {
  title: string;
  lead: string;
  action?: React.ReactNode;
  secondary?: React.ReactNode;
}) {
  return (
    <div className="cine-empty-panel">
      <h2>{title}</h2>
      <p>{lead}</p>
      {action}
      {secondary ? <div className="cine-empty-secondary">{secondary}</div> : null}
    </div>
  );
}

export function CineModal({
  label,
  role = "dialog",
  children,
  onClose,
}: {
  label: string;
  role?: "dialog" | "alertdialog";
  children: React.ReactNode;
  onClose?: () => void;
}) {
  return (
    <div className="dialog" role={role} aria-label={label} onClick={onClose}>
      <article onClick={(event) => event.stopPropagation()}>{children}</article>
    </div>
  );
}

export function CineProgress({ children }: { children: React.ReactNode }) {
  return <p className="cine-progress" role="status">{children}</p>;
}

export function CineSectionHead({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="cine-section-head">
      <h1>{title}</h1>
      {children ? <div className="cine-toolbar">{children}</div> : null}
    </div>
  );
}
