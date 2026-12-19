import type { ButtonHTMLAttributes, Ref } from "react";

import Icon, { type IconName } from "./Icon.tsx";
import "./IconButton.css";

type IconButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "aria-label" | "children"
> & {
  icon: IconName;
  label: string;
  ref?: Ref<HTMLButtonElement>;
};

export default function IconButton({
  icon,
  label,
  className,
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={`icon-button${className ? ` ${className}` : ""}`}
      {...props}
    >
      <Icon name={icon} />
    </button>
  );
}
