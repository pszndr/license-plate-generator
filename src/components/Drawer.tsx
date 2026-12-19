import { useEffect, useRef, type ReactNode } from "react";

import IconButton from "./IconButton.tsx";
import "./Drawer.css";

type DrawerProps = {
  id?: string;
  open: boolean;
  onClose: () => void;
  title: string;
  closeLabel: string;
  children: ReactNode;
};

export default function Drawer({
  id,
  open,
  onClose,
  title,
  closeLabel,
  children
}: DrawerProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = `${id ?? "drawer"}-title`;

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <>
      <div
        className={`drawer-backdrop${open ? " open" : ""}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        id={id}
        className={`drawer${open ? " open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        // Keeps keyboard focus and screen readers out of the drawer while closed.
        inert={!open}
      >
        <header className="drawer-header">
          <h2 id={titleId}>{title}</h2>
          <IconButton
            ref={closeButtonRef}
            icon="close"
            label={closeLabel}
            onClick={onClose}
          />
        </header>
        {children}
      </aside>
    </>
  );
}
