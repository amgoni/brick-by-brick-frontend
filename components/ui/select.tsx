"use client";

import { Check, ChevronDown } from "lucide-react";
import { Popover as PopoverPrimitive } from "radix-ui";
import {
  Children,
  Fragment,
  isValidElement,
  useId,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { useFieldControl } from "@/components/ui/field";
import { controlClasses } from "@/components/ui/input";
import { cn } from "@/lib/cn";

/**
 * A dropdown, styled like an input and drawn by us instead of the browser.
 *
 * The API is the native <select>'s on purpose, so a form reads the same either
 * way: `<option>` and `<optgroup>` children, `value` / `defaultValue`, and an
 * `onChange` that gets a real change event (`event.target.value`). Under the
 * custom control sits a hidden native <select> that holds the value, so `name`
 * and form submission still work.
 *
 * - A disabled option with an empty value is a placeholder ("Choose a client"):
 *   shown muted in the box until something is picked, left out of the list.
 * - Keyboard: ↑ ↓ (or Space / Enter) open the list, ↑ ↓ Home End move through
 *   it, Enter or Space pick, Esc closes, and typing jumps to a match.
 * - Options are 44px tall on phones, 36px from the breakpoint up. The list is
 *   as wide as the box and scrolls when it's long.
 *
 * `className` sizes the box (`w-60`); `placeholder` is what shows when no
 * option matches the value.
 */

type NativeSelectProps = Omit<React.ComponentProps<"select">, "multiple" | "size" | "children">;

export interface SelectProps extends NativeSelectProps {
  children?: ReactNode;
  placeholder?: string;
}

interface OptionItem {
  value: string;
  label: ReactNode;
  /** The label as plain text, for typeahead and the screen reader. */
  text: string;
  disabled: boolean;
  /** A disabled option with no value: the "Choose…" line. */
  placeholder: boolean;
}

interface OptionGroup {
  label: string | undefined;
  options: OptionItem[];
}

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

/** Read the <option> / <optgroup> children (through fragments) into groups. */
function readOptions(children: ReactNode): OptionGroup[] {
  const groups: OptionGroup[] = [];
  let loose: OptionGroup | undefined;

  const visit = (nodes: ReactNode, into: OptionGroup | undefined) => {
    Children.forEach(nodes, (child) => {
      if (!isValidElement(child)) return;
      const element = child as ReactElement<{
        value?: string | number | readonly string[];
        label?: string;
        disabled?: boolean;
        children?: ReactNode;
      }>;
      if (element.type === Fragment) {
        visit(element.props.children, into);
      } else if (element.type === "optgroup") {
        const group: OptionGroup = { label: element.props.label, options: [] };
        groups.push(group);
        loose = undefined;
        visit(element.props.children, group);
      } else if (element.type === "option") {
        const text = textOf(element.props.children);
        const value = String(element.props.value ?? text);
        const target =
          into ??
          loose ??
          (loose = (() => {
            const group: OptionGroup = { label: undefined, options: [] };
            groups.push(group);
            return group;
          })());
        target.options.push({
          value,
          label: element.props.children,
          text,
          disabled: Boolean(element.props.disabled),
          placeholder: Boolean(element.props.disabled) && value === "",
        });
      }
    });
  };

  visit(children, undefined);
  return groups;
}

export function Select({
  className,
  children,
  placeholder = "Choose",
  value,
  defaultValue,
  onChange,
  name,
  form,
  required,
  disabled,
  id,
  onKeyDown,
  ...props
}: SelectProps) {
  const field = useFieldControl();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [inner, setInner] = useState<string | undefined>(
    defaultValue === undefined ? undefined : String(defaultValue),
  );
  const nativeRef = useRef<HTMLSelectElement>(null);
  const typed = useRef({ text: "", timer: 0 });

  const groups = readOptions(children);
  const all = groups.flatMap((group) => group.options);
  // What can be picked, in the order it's shown: the list's keyboard walks this.
  const listed = all.filter((option) => !option.placeholder);
  const firstPickable = all.find((option) => !option.disabled);

  const current =
    value !== undefined ? String(value) : (inner ?? firstPickable?.value ?? all[0]?.value ?? "");
  const selected = all.find((option) => option.value === current);
  const showingPlaceholder = !selected || selected.placeholder;
  const shown = selected?.placeholder ? selected.label : selected ? selected.label : placeholder;

  function pick(option: OptionItem) {
    if (option.disabled) return;
    setOpen(false);
    const native = nativeRef.current;
    if (!native || option.value === current) return;
    // Set it on the hidden <select> and let a real change event bubble, so the
    // call site's onChange gets a genuine event, as it would from a native one.
    native.value = option.value;
    native.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function move(to: number) {
    if (listed.length === 0) return;
    const index = Math.min(Math.max(to, 0), listed.length - 1);
    setActive(index);
    document.getElementById(`${listId}-${index}`)?.scrollIntoView({ block: "nearest" });
  }

  /** Step from `from` in `direction`, over options that are disabled. */
  function step(from: number, direction: 1 | -1) {
    let index = from + direction;
    while (listed[index]?.disabled) index += direction;
    if (index >= 0 && index < listed.length) move(index);
  }

  function typeahead(character: string) {
    const buffer = typed.current;
    window.clearTimeout(buffer.timer);
    buffer.text += character.toLowerCase();
    buffer.timer = window.setTimeout(() => (buffer.text = ""), 600);
    // The same letter pressed again cycles through the matches.
    const query = /^(.)\1*$/.test(buffer.text) ? buffer.text.charAt(0) : buffer.text;
    const from = query.length === 1 ? active + 1 : active;
    for (let offset = 0; offset < listed.length; offset += 1) {
      const index = (from + offset) % listed.length;
      const option = listed[index];
      if (option && !option.disabled && option.text.toLowerCase().startsWith(query)) {
        move(index);
        return;
      }
    }
  }

  function onListKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        step(active, 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        step(active, -1);
        break;
      case "Home":
        event.preventDefault();
        step(-1, 1);
        break;
      case "End":
        event.preventDefault();
        step(listed.length, -1);
        break;
      case "Enter":
      case " ": {
        event.preventDefault();
        const option = listed[active];
        if (option) pick(option);
        break;
      }
      case "Tab":
        setOpen(false);
        break;
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          event.preventDefault();
          typeahead(event.key);
        }
    }
  }

  function onOpenChange(next: boolean) {
    if (next) {
      const at = listed.findIndex((option) => option.value === current);
      setActive(
        at >= 0
          ? at
          : Math.max(
              listed.findIndex((option) => !option.disabled),
              0,
            ),
      );
    }
    setOpen(next);
  }

  return (
    <div data-slot="select" className={cn("relative w-full min-w-0", className)}>
      <PopoverPrimitive.Root open={open} onOpenChange={onOpenChange}>
        <PopoverPrimitive.Trigger asChild>
          <button
            type="button"
            {...field}
            id={id ?? field.id}
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            disabled={disabled}
            onKeyDown={(event) => {
              (onKeyDown as React.KeyboardEventHandler<HTMLButtonElement> | undefined)?.(event);
              if (event.defaultPrevented || open) return;
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                onOpenChange(true);
              }
            }}
            className={cn(
              controlClasses,
              "flex h-control items-center justify-between gap-2 bg-surface pr-3 pl-3 text-left",
              "data-[state=open]:border-accent data-[state=open]:ring-3 data-[state=open]:ring-ring",
            )}
            {...(props as React.ComponentProps<"button">)}
          >
            <span className={cn("min-w-0 flex-1 truncate", showingPlaceholder && "text-ink-3")}>
              {shown}
            </span>
            <ChevronDown
              aria-hidden="true"
              className={cn(
                "shrink-0 text-ink-3 transition-transform duration-150",
                open && "rotate-180",
              )}
            />
          </button>
        </PopoverPrimitive.Trigger>

        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content
            id={listId}
            data-slot="select-content"
            role="listbox"
            tabIndex={-1}
            aria-activedescendant={listed[active] ? `${listId}-${active}` : undefined}
            align="start"
            sideOffset={6}
            collisionPadding={8}
            onKeyDown={onListKeyDown}
            onOpenAutoFocus={(event) => {
              // Focus the list itself, so the arrow keys and typeahead work at once.
              event.preventDefault();
              (event.currentTarget as HTMLElement).focus({ preventScroll: true });
              document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
            }}
            className={cn(
              "z-50 max-h-[min(18rem,var(--radix-popover-content-available-height))] min-w-40 overflow-y-auto rounded-xl border border-line-strong bg-surface p-1 text-ink shadow-pop outline-hidden",
              "w-(--radix-popover-trigger-width)",
              "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
              "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95",
              "data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2",
            )}
          >
            {groups.map((group, groupIndex) => {
              const visible = group.options.filter((option) => !option.placeholder);
              if (visible.length === 0) return null;
              return (
                <div
                  key={groupIndex}
                  role={group.label ? "group" : "presentation"}
                  aria-label={group.label}
                >
                  {group.label && (
                    <div aria-hidden="true" className="px-2.5 pt-2 pb-1 caps text-ink-3">
                      {group.label}
                    </div>
                  )}
                  {visible.map((option) => {
                    const index = listed.indexOf(option);
                    const isSelected = option.value === current;
                    return (
                      <div
                        key={option.value}
                        id={`${listId}-${index}`}
                        role="option"
                        aria-selected={isSelected}
                        aria-disabled={option.disabled || undefined}
                        data-active={index === active ? "" : undefined}
                        onPointerMove={() => {
                          if (!option.disabled && index !== active) setActive(index);
                        }}
                        onClick={() => pick(option)}
                        className={cn(
                          "relative flex min-h-11 cursor-default items-center gap-2.5 rounded-md py-1 pr-8 pl-2.5 text-lg select-none md:min-h-9 md:text-md",
                          "data-active:bg-hover",
                          isSelected && "font-medium",
                          option.disabled && "pointer-events-none opacity-50",
                        )}
                      >
                        <span className="min-w-0 flex-1 truncate">{option.label}</span>
                        {isSelected && (
                          <Check
                            aria-hidden="true"
                            className="absolute right-2.5 shrink-0 text-ink"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>

      {/* Holds the value for forms and sends the change event; not for people. */}
      <select
        ref={nativeRef}
        aria-hidden="true"
        tabIndex={-1}
        name={name}
        form={form}
        required={required}
        disabled={disabled}
        value={current}
        onChange={(event) => {
          setInner(event.target.value);
          onChange?.(event);
        }}
        className="pointer-events-none absolute inset-0 -z-10 opacity-0"
      >
        {children}
      </select>
    </div>
  );
}
