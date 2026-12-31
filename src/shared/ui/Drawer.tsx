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

// Makes everything outside `elements` inert and returns a function that undoes it.
function isolate(elements: Element[]): () => void {
  const changed: Element[] = [];
  let node = elements[0];
  while (node && node !== document.body) {
    for (const sibling of node.parentElement?.children ?? []) {
      if (sibling === node || elements.includes(sibling)) continue;
      if (sibling.hasAttribute("inert")) continue;
      sibling.setAttribute("inert", "");
      changed.push(sibling);
    }
    node = node.parentElement!;
  }
  return () => changed.forEach(element => element.removeAttribute("inert"));
}

export default function Drawer({
  id,
  open,
  onClose,
  title,
  closeLabel,
  children
}: DrawerProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const titleId = `${id ?? "drawer"}-title`;

  // Separate from the Escape listener so a new onClose never moves focus.
  useEffect(() => {
    if (!open) return;
    // Read before going inert, which would take focus away from the opener.
    const opener = document.activeElement;
    const restore = isolate([drawerRef.current!, backdropRef.current!]);
    closeButtonRef.current?.focus();
    return () => {
      restore();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <>
      <div
        ref={backdropRef}
        className={`drawer-backdrop${open ? " open" : ""}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        ref={drawerRef}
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
