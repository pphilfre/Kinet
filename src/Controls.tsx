import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { TextInput } from "@astryxdesign/core/TextInput";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@astryxdesign/core/SegmentedControl";
import { useRef, useState, type ReactNode } from "react";

export function Action({
  name,
  title = name,
  icon,
  compact = false,
  active,
  disabled = false,
  primary = false,
  onClick,
  className = "",
}: {
  name: string;
  title?: string;
  icon?: ReactNode;
  compact?: boolean;
  active?: boolean;
  disabled?: boolean;
  primary?: boolean;
  onClick: () => void;
  className?: string;
}) {
  const props = {
    label: name,
    title,
    icon,
    size: "sm" as const,
    variant: primary ? ("primary" as const) : ("ghost" as const),
    isDisabled: disabled,
    onClick,
    "aria-pressed": active,
    className: "kinAction " + className + (active ? " isCurrent" : ""),
  };
  return compact ? (
    <IconButton {...props} icon={icon} />
  ) : (
    <Button {...props} />
  );
}
export function Switcher({
  items,
  value,
  change,
  label,
}: {
  items: string[];
  value: string;
  change: (v: string) => void;
  label: string;
}) {
  return (
    <SegmentedControl size="sm" label={label} value={value} onChange={change}>
      {items.map((i) => (
        <SegmentedControlItem key={i} value={i} label={i} />
      ))}
    </SegmentedControl>
  );
}
export function Field({
  label,
  value,
  set,
  type = "number",
}: {
  label: string;
  value: string | number;
  set: (v: string) => void;
  type?: string;
}) {
  const [draft, edit] = useState<string | null>(null);
  const changed = useRef<string | null>(null);
  function update(v: string) {
    edit(v);
    changed.current = v;
  }
  function finish() {
    const v = changed.current?.trim();
    changed.current = null;
    edit(null);
    if (v && v !== String(value) && (type === "text" || Number.isFinite(+v)))
      set(v);
  }
  const common = {
    label,
    isLabelHidden: true,
    size: "sm" as const,
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Escape") {
        changed.current = null;
        edit(null);
        e.stopPropagation();
        e.currentTarget.blur();
      }
      if (e.key === "Enter") e.currentTarget.blur();
    },
  };
  return (
    <div
      className={"kinField " + (type === "text" ? "nameField" : "numberField")}
      onBlur={finish}
    >
      <span>{label}</span>
      {type === "text" ? (
        <TextInput
          {...common}
          value={draft ?? String(value)}
          onChange={(v) => update(v.slice(0, 80))}
          hasClear={false}
        />
      ) : (
        <NumberInput
          {...common}
          isWheelEnabled={false}
          hasNumberSteppers={false}
          value={Number(draft ?? value)}
          onChange={(n) => update(String(n))}
          formatValue={(n) => String(n)}
        />
      )}
    </div>
  );
}
