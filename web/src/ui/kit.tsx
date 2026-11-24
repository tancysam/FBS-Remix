import {
  Alert,
  Button as ChakraButton,
  ChakraProvider,
  Checkbox as ChakraCheckbox,
  createListCollection,
  createSystem,
  createToaster,
  DatePicker,
  type DateValue,
  defaultBaseConfig,
  Dialog as ChakraDialog,
  EmptyState as ChakraEmptyState,
  Field,
  Input as ChakraInput,
  parseDate,
  Popover as ChakraPopover,
  Portal,
  SegmentGroup,
  Select as ChakraSelect,
  Textarea as ChakraTextarea,
  Toast as ChakraToast,
  Toaster,
  type ToasterProps,
  Tooltip as ChakraTooltip,
  useDatePickerContext,
} from "@chakra-ui/react";
import clsx from "clsx";
import { Check, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, CircleX, Info, Loader2, Search, TriangleAlert, X } from "lucide-react";
import {
  type ButtonHTMLAttributes,
  createContext,
  type InputHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type Ref,
  type RefObject,
  type TextareaHTMLAttributes,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { byKeyboard } from "../lib/input";
import logoSvg from "../../../extension/assets/icon/icon.svg?raw";

/**
 * Shared building blocks. Every page uses these so controls look and behave the same everywhere.
 * They are built on Chakra UI's unstyled parts, which bring the behaviour (focus, keyboard, positioning,
 * dismissal), and styled by ui/kit.css with the app's tokens. Feature code uses this file, not Chakra.
 */

/**
 * Chakra's base config without its theme, reset or cascade layers: Chakra adds no global CSS and no layer
 * order of its own, so the app's layers (index.css) and colour mode stay as they are.
 */
const system = createSystem(defaultBaseConfig, { preflight: false, disableLayers: true });

/**
 * Where floating parts (a select's list, a calendar, a popover) are added. Inside a dialog they go into the
 * dialog itself, so its focus trap and outside-click handling treat them as part of it.
 */
const LayerContext = createContext<RefObject<HTMLElement | null> | null>(null);

function Layer({ children }: { children: ReactNode }) {
  const container = useContext(LayerContext);
  return <Portal container={container ?? undefined}>{children}</Portal>;
}

const useStrategy = (): "fixed" | "absolute" => (useContext(LayerContext) ? "fixed" : "absolute");

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "brand" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  /** Shows a spinner and swallows presses. The button keeps keyboard focus, unlike a disabled one. */
  busy?: boolean;
  icon?: ReactNode;
  ref?: Ref<HTMLButtonElement>;
};

export function Button({ variant = "secondary", size = "md", busy, icon, className, children, onClick, ...rest }: ButtonProps) {
  return (
    <ChakraButton
      unstyled
      type="button"
      {...rest}
      aria-busy={busy || undefined}
      aria-disabled={busy || rest["aria-disabled"] || undefined}
      onClick={busy ? (event: ReactMouseEvent<HTMLButtonElement>) => event.preventDefault() : onClick}
      className={clsx("k-btn", `k-btn-${variant}`, size !== "md" && `k-btn-${size}`, "shrink-0", className)}
    >
      {busy && <span className="k-btn-loader" aria-hidden />}
      <span className="k-btn-label">
        {icon}
        {children}
      </span>
    </ChakraButton>
  );
}

/**
 * A button that cannot be used here, which still says why. It looks switched off but stays in the tab order:
 * hovering or focusing it shows the reason, and so does a tap, since a touch screen has no hover. Screen
 * readers hear it as unavailable, followed by the reason.
 */
export function LockedButton({
  reason,
  icon,
  size = "md",
  className,
  children,
}: {
  reason: string;
  icon?: ReactNode;
  size?: "sm" | "md" | "lg";
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  // Opened by a tap or click: stays until the next press elsewhere, as leaving the button means nothing on touch.
  const [pinned, setPinned] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const reasonId = useId();
  const strategy = useStrategy();
  useEffect(() => {
    if (!pinned) return;
    const doc = ref.current?.ownerDocument ?? document;
    const release = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      if (event.type === "pointerdown" && ref.current?.contains(event.target as Node)) return;
      setPinned(false);
      setOpen(false);
    };
    doc.addEventListener("pointerdown", release, true);
    doc.addEventListener("keydown", release, true);
    return () => {
      doc.removeEventListener("pointerdown", release, true);
      doc.removeEventListener("keydown", release, true);
    };
  }, [pinned]);
  return (
    <ChakraTooltip.Root
      open={open}
      onOpenChange={(details) => {
        if (!details.open && pinned) return;
        setOpen(details.open);
      }}
      openDelay={150}
      closeDelay={80}
      closeOnClick={false}
      closeOnPointerDown={false}
      positioning={{ placement: "top-end", flip: ["bottom-end"], gutter: 8, overflowPadding: 10, strategy }}
      lazyMount
      unmountOnExit
    >
      <ChakraTooltip.Trigger asChild>
        <button
          ref={ref}
          type="button"
          aria-disabled="true"
          aria-describedby={reasonId}
          onClick={() => {
            setPinned(true);
            setOpen(true);
          }}
          className={clsx("k-btn", "k-btn-locked", size !== "md" && `k-btn-${size}`, "shrink-0", className)}
        >
          <span className="k-btn-label">
            {icon}
            {children}
          </span>
        </button>
      </ChakraTooltip.Trigger>
      <span id={reasonId} className="sr-only">
        {reason}
      </span>
      <Layer>
        <ChakraTooltip.Positioner className="k-positioner">
          <ChakraTooltip.Content className="k-tip" aria-hidden>
            <ChakraTooltip.Arrow className="k-tip-arrow">
              <ChakraTooltip.ArrowTip />
            </ChakraTooltip.Arrow>
            {reason}
          </ChakraTooltip.Content>
        </ChakraTooltip.Positioner>
      </Layer>
    </ChakraTooltip.Root>
  );
}

export function IconButton({ label, className, children, active, ...rest }: Omit<ButtonProps, "variant" | "size" | "busy" | "icon"> & { label: string; active?: boolean }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-label={label}
      title={label}
      {...rest}
      className={clsx("k-btn-icon size-8 shrink-0 px-0", active && "bg-brand-soft text-brand", className)}
    >
      {children}
    </Button>
  );
}

/** A toggle shown as a pill. `aria-pressed` tells assistive tech whether it is on. */
export function Chip({
  on,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean; ref?: Ref<HTMLButtonElement> }) {
  return (
    <Button
      size="sm"
      aria-pressed={on}
      {...rest}
      className={clsx(
        "rounded-full",
        on
          ? "border-brand bg-brand-soft text-brand"
          : "border-line-strong bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink",
        className,
      )}
    >
      {children}
    </Button>
  );
}

export interface Option {
  value: string;
  label: string;
  disabled?: boolean;
}

// The app uses "" for "any". An empty item value is easy to mistake for "nothing chosen", so a stand-in carries it.
const NO_VALUE = "\u0000none";

/**
 * The choices as the select takes them. A value is listed once, the first time it appears: FBS's own lists
 * carry a blank "All" entry, which would otherwise sit, ticked, beside the caller's "All buildings".
 */
function choicesFor(options: Option[], value: string) {
  const seen = new Set<string>();
  const unique = options.filter((o) => !seen.has(o.value) && seen.add(o.value));
  const items = unique.map((o) => (o.value === "" ? { ...o, value: NO_VALUE } : o));
  const current = value === "" && seen.has("") ? NO_VALUE : value;
  return {
    items,
    value: current,
    read: (next: string) => (next === NO_VALUE ? "" : next),
  };
}

function KitSelect({
  label,
  labelHidden,
  hint,
  value,
  onChange,
  options,
  placeholder = "Select an option",
  disabled,
  id,
  className,
  triggerClassName,
}: {
  label: string;
  labelHidden?: boolean;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
  triggerClassName?: string;
}) {
  const choices = choicesFor(options, value);
  const collection = createListCollection({
    items: choices.items,
    itemToValue: (o) => o.value,
    itemToString: (o) => o.label,
    isItemDisabled: (o) => Boolean(o.disabled),
  });
  const hintId = useId();
  const strategy = useStrategy();
  return (
    <ChakraSelect.Root
      unstyled
      collection={collection}
      value={choices.value === "" ? [] : [choices.value]}
      onValueChange={(details) => onChange(choices.read(details.value[0] ?? ""))}
      disabled={disabled}
      ids={id ? { trigger: id } : undefined}
      positioning={{ placement: "bottom-start", flip: ["top-start"], gutter: 4, overflowPadding: 12, sameWidth: false, fitViewport: true, strategy }}
      lazyMount
      unmountOnExit
      className={clsx("k-select", className)}
    >
      <ChakraSelect.Label className={clsx("k-label", labelHidden && "k-sr-only")}>{label}</ChakraSelect.Label>
      <ChakraSelect.Trigger className={clsx("k-select-trigger", triggerClassName)} aria-describedby={hint ? hintId : undefined}>
        {/* A value that is not (yet) in the list shows nothing rather than the placeholder, for example while the list loads. */}
        <ChakraSelect.ValueText className="k-select-value" placeholder={placeholder} data-placeholder={choices.value === "" ? "" : undefined}>
          {choices.value === "" ? undefined : (choices.items.find((o) => o.value === choices.value)?.label ?? <span />)}
        </ChakraSelect.ValueText>
        <ChakraSelect.Indicator className="k-select-chevron">
          <ChevronDown size={16} strokeWidth={1.75} aria-hidden />
        </ChakraSelect.Indicator>
      </ChakraSelect.Trigger>
      <Layer>
        <ChakraSelect.Positioner className="k-select-positioner">
          <ChakraSelect.Content className="k-select-content">
            {collection.items.map((item) => (
              <ChakraSelect.Item key={item.value} item={item} className="k-select-item">
                <ChakraSelect.ItemText>{item.label}</ChakraSelect.ItemText>
                <ChakraSelect.ItemIndicator className="k-select-indicator">
                  <Check size={16} strokeWidth={1.75} aria-hidden />
                </ChakraSelect.ItemIndicator>
              </ChakraSelect.Item>
            ))}
          </ChakraSelect.Content>
        </ChakraSelect.Positioner>
      </Layer>
      {hint && (
        <span id={hintId} className="k-select-hint">
          {hint}
        </span>
      )}
    </ChakraSelect.Root>
  );
}

/** A choice shown as a pill that is only as wide as what is chosen. */
export function ChipSelect({
  label,
  on,
  value,
  onChange,
  options,
  disabled,
  className,
}: {
  label: string;
  on?: boolean;
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  disabled?: boolean;
  className?: string;
}) {
  return (
    <KitSelect
      label={label}
      labelHidden
      placeholder={label}
      disabled={disabled}
      value={value}
      onChange={onChange}
      options={options}
      className="shrink-0"
      triggerClassName={clsx(
        "h-8 min-h-8 w-auto justify-self-start gap-1.5 rounded-full border-line-strong bg-surface pr-2 pl-3 font-medium whitespace-nowrap text-ink-2 [&_svg]:size-3.5",
        on && "border-brand bg-brand-soft text-brand",
        className,
      )}
    />
  );
}

/**
 * Any number of choices from a list, which stays open while they are ticked. An option with the value "" means
 * "all" and stands for nothing chosen: ticking it clears the others, and ticking any other unticks it.
 */
function KitMultiSelect({
  label,
  labelHidden,
  hint,
  values,
  onChange,
  options,
  placeholder = "Select options",
  disabled,
  className,
  triggerClassName,
}: {
  label: string;
  labelHidden?: boolean;
  hint?: string;
  values: string[];
  onChange: (values: string[]) => void;
  options: Option[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
}) {
  const choices = choicesFor(options, "");
  const hasAll = choices.value === NO_VALUE;
  const chosen = values.length > 0 ? values : hasAll ? [NO_VALUE] : [];
  const collection = createListCollection({
    items: choices.items,
    itemToValue: (o) => o.value,
    itemToString: (o) => o.label,
    isItemDisabled: (o) => Boolean(o.disabled),
  });
  const hintId = useId();
  const strategy = useStrategy();
  // The first chosen name the list has. One not in the list (yet), for example while it loads, still counts in "+N".
  const first = chosen.map((v) => choices.items.find((o) => o.value === v)?.label).find((l) => l !== undefined);
  const more = chosen.length - 1;
  return (
    <ChakraSelect.Root
      unstyled
      multiple
      closeOnSelect={false}
      collection={collection}
      value={chosen}
      onValueChange={(details) => {
        const next = details.value;
        // "All" was just ticked: it replaces everything else.
        if (next.includes(NO_VALUE) && !chosen.includes(NO_VALUE)) return onChange([]);
        onChange(next.filter((v) => v !== NO_VALUE));
      }}
      disabled={disabled}
      positioning={{ placement: "bottom-start", flip: ["top-start"], gutter: 4, overflowPadding: 12, sameWidth: false, fitViewport: true, strategy }}
      lazyMount
      unmountOnExit
      className={clsx("k-select", className)}
    >
      <ChakraSelect.Label className={clsx("k-label", labelHidden && "k-sr-only")}>{label}</ChakraSelect.Label>
      <ChakraSelect.Trigger className={clsx("k-select-trigger", triggerClassName)} aria-describedby={hint ? hintId : undefined}>
        <ChakraSelect.ValueText className="k-select-value k-select-values" placeholder={placeholder} data-placeholder={chosen.length === 0 ? "" : undefined}>
          {chosen.length === 0 ? undefined : first === undefined ? (
            // Choices that are not (yet) in the list show nothing rather than the placeholder.
            <span />
          ) : (
            <>
              <span className="k-select-first">{first}</span>
              {more > 0 && (
                <span className="k-select-more">
                  <span aria-hidden>+{more}</span>
                  <span className="k-sr-only"> and {more} more</span>
                </span>
              )}
            </>
          )}
        </ChakraSelect.ValueText>
        <ChakraSelect.Indicator className="k-select-chevron">
          <ChevronDown size={16} strokeWidth={1.75} aria-hidden />
        </ChakraSelect.Indicator>
      </ChakraSelect.Trigger>
      <Layer>
        <ChakraSelect.Positioner className="k-select-positioner">
          <ChakraSelect.Content className="k-select-content">
            {collection.items.map((item) => (
              <ChakraSelect.Item key={item.value} item={item} className="k-select-item k-select-item-multi">
                {/* Every choice has a box, ticked or not, so it is plain that more than one can be chosen. */}
                <span className="k-select-box" aria-hidden>
                  <Check size={12} strokeWidth={2.5} />
                </span>
                <ChakraSelect.ItemText>{item.label}</ChakraSelect.ItemText>
              </ChakraSelect.Item>
            ))}
          </ChakraSelect.Content>
        </ChakraSelect.Positioner>
      </Layer>
      {hint && (
        <span id={hintId} className="k-select-hint">
          {hint}
        </span>
      )}
    </ChakraSelect.Root>
  );
}

/** Any number of choices from a list. `values` is empty when nothing (or the "" option, "all") is chosen. */
export function MultiSelect({
  label,
  hint,
  values,
  onChange,
  options,
  placeholder,
  disabled,
  className,
}: {
  label: string;
  hint?: string;
  values: string[];
  onChange: (values: string[]) => void;
  options: Option[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <KitMultiSelect
      label={label}
      hint={hint}
      placeholder={placeholder}
      disabled={disabled}
      values={values}
      onChange={onChange}
      options={options}
      className={clsx("min-w-0", className)}
    />
  );
}

/** Any number of choices, shown as a pill that is only as wide as what is chosen. */
export function ChipMultiSelect({
  label,
  values,
  onChange,
  options,
  disabled,
  className,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  options: Option[];
  disabled?: boolean;
  className?: string;
}) {
  return (
    <KitMultiSelect
      label={label}
      labelHidden
      placeholder={label}
      disabled={disabled}
      values={values}
      onChange={onChange}
      options={options}
      className="shrink-0"
      triggerClassName={clsx(
        "h-8 min-h-8 w-auto justify-self-start gap-1.5 rounded-full border-line-strong bg-surface pr-2 pl-3 font-medium whitespace-nowrap text-ink-2 [&_svg]:size-3.5",
        values.length > 0 && "border-brand bg-brand-soft text-brand",
        className,
      )}
    />
  );
}

/** One choice out of a few, all visible at once. The chosen one is raised and checked, like a radio button. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T | undefined;
  options: { id: T; label: string }[];
  onChange: (id: T) => void;
  className?: string;
}) {
  const frame = useRef<HTMLDivElement>(null);

  // When the options are wider than the frame, it scrolls inside itself. Edges fade only on the side with more to see.
  useLayoutEffect(() => {
    const node = frame.current;
    if (!node) return;
    const edges = () => {
      node.toggleAttribute("data-fade-start", node.scrollLeft > 1);
      node.toggleAttribute("data-fade-end", node.scrollWidth - node.clientWidth - node.scrollLeft > 1);
    };
    edges();
    node.addEventListener("scroll", edges, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(edges);
    observer?.observe(node);
    return () => {
      node.removeEventListener("scroll", edges);
      observer?.disconnect();
    };
  }, [options.length]);

  // The chosen option is always scrolled fully into view.
  useEffect(() => {
    const node = frame.current;
    const item = node?.querySelector<HTMLElement>('[data-state="checked"]');
    if (!node || !item || node.scrollWidth <= node.clientWidth) return;
    const start = item.offsetLeft - 20;
    const end = item.offsetLeft + item.offsetWidth + 20 - node.clientWidth;
    const left = node.scrollLeft > start ? start : node.scrollLeft < end ? end : node.scrollLeft;
    if (left !== node.scrollLeft) node.scrollTo({ left: Math.max(0, left) });
  }, [value]);

  return (
    <SegmentGroup.Root
      unstyled
      ref={frame}
      value={value ?? null}
      onValueChange={(details) => details.value && onChange(details.value as T)}
      aria-label={label}
      className={clsx("k-seg", className)}
    >
      <SegmentGroup.Indicator className="k-seg-indicator" />
      {options.map((option) => (
        <SegmentGroup.Item key={option.id} value={option.id} className="k-seg-item">
          <SegmentGroup.ItemText>{option.label}</SegmentGroup.ItemText>
          <SegmentGroup.ItemHiddenInput />
        </SegmentGroup.Item>
      ))}
    </SegmentGroup.Root>
  );
}

/** One choice from a list. `value` and `onChange` use plain strings; "" is allowed as a choice. */
export function Select({
  label,
  hideLabel,
  hint,
  value,
  onChange,
  options,
  placeholder,
  disabled,
  id,
  className,
}: {
  label: string;
  hideLabel?: boolean;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}) {
  return (
    <KitSelect
      label={label}
      labelHidden={hideLabel}
      hint={hint}
      placeholder={placeholder}
      disabled={disabled}
      id={id}
      value={value}
      onChange={onChange}
      options={options}
      className={clsx("min-w-0", className)}
    />
  );
}

type FieldProps = { label: string; hint?: string; error?: string };

/** A text field with its label above. `hint` sits under the field, and `error` is announced when it appears. */
export function Input({
  label,
  hint,
  error,
  id,
  className,
  disabled,
  readOnly,
  required,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & FieldProps & { ref?: Ref<HTMLInputElement> }) {
  return (
    <Field.Root invalid={Boolean(error)} disabled={disabled} readOnly={readOnly} required={required} ids={id ? { control: id } : undefined} className="k-field">
      <Field.Label className="k-label">{label}</Field.Label>
      <ChakraInput unstyled {...rest} className={clsx("k-input", className)} />
      {hint && <Field.HelperText className="k-message k-hint">{hint}</Field.HelperText>}
      {error && (
        <Field.ErrorText className="k-message k-error" role="alert">
          {error}
        </Field.ErrorText>
      )}
    </Field.Root>
  );
}

export function Textarea({
  label,
  hint,
  error,
  id,
  className,
  disabled,
  readOnly,
  required,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps & { ref?: Ref<HTMLTextAreaElement> }) {
  return (
    <Field.Root invalid={Boolean(error)} disabled={disabled} readOnly={readOnly} required={required} ids={id ? { control: id } : undefined} className="k-field">
      <Field.Label className="k-label leading-[inherit]">{label}</Field.Label>
      <ChakraTextarea unstyled {...rest} className={clsx("k-textarea", className)} />
      {hint && <Field.HelperText className="k-message k-hint">{hint}</Field.HelperText>}
      {error && (
        <Field.ErrorText className="k-message k-error" role="alert">
          {error}
        </Field.ErrorText>
      )}
    </Field.Root>
  );
}

/** A search box with a clear button. `onChange` gets the text. */
export function SearchField({
  label,
  hideLabel,
  value,
  onChange,
  className,
  id,
  ref,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange" | "size"> & {
  label: string;
  value: string;
  hideLabel?: boolean;
  onChange: (value: string) => void;
  ref?: Ref<HTMLInputElement>;
}) {
  const input = useRef<HTMLInputElement | null>(null);
  const setRefs = useCallback(
    (node: HTMLInputElement | null) => {
      input.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );
  // Clearing returns focus to the field, since the clear button goes away under the pointer.
  const clear = () => {
    onChange("");
    input.current?.focus();
  };
  return (
    <Field.Root ids={id ? { control: id } : undefined} className={clsx("k-search", className)}>
      <Field.Label className={clsx("k-label", hideLabel && "k-sr-only")}>{label}</Field.Label>
      <div className="k-search-shell" data-filled={value ? "" : undefined}>
        <Search width={18} height={18} aria-hidden />
        <ChakraInput unstyled {...rest} ref={setRefs} type="search" value={value} onChange={(event) => onChange(event.target.value)} className="k-search-input" />
        <span className="k-search-clear-slot">
          {value ? (
            <button type="button" className="k-search-clear" onClick={clear} aria-label="Clear search">
              <X width={16} height={16} aria-hidden />
            </button>
          ) : null}
        </span>
      </div>
    </Field.Root>
  );
}

/** A tick box. Give it a `label`, or an `aria-label` where the row it sits in already says what it is. */
export function Checkbox({
  label,
  hint,
  checked,
  onChange,
  disabled,
  className,
  "aria-label": ariaLabel,
}: {
  label?: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  const hintId = useId();
  return (
    <ChakraCheckbox.Root unstyled checked={checked} disabled={disabled} onCheckedChange={(details) => onChange(details.checked === true)} className="k-check">
      <ChakraCheckbox.HiddenInput aria-label={ariaLabel ?? (label ? undefined : "Checkbox")} aria-describedby={hint ? hintId : undefined} />
      <ChakraCheckbox.Control className={clsx("k-check-box", className)}>
        <span className="k-check-visual" aria-hidden>
          <span className="k-check-fill" />
          <svg className="k-check-mark" viewBox="0 0 18 18" fill="none" focusable="false">
            <path pathLength={1} d="M4.25 9.25 L7.25 12.25 L13.75 5.75" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </ChakraCheckbox.Control>
      {label || hint ? (
        <span className="k-check-copy">
          {label && <ChakraCheckbox.Label className="k-check-label">{label}</ChakraCheckbox.Label>}
          {hint && (
            <span id={hintId} className="k-check-hint">
              {hint}
            </span>
          )}
        </span>
      ) : null}
    </ChakraCheckbox.Root>
  );
}

// Days go in and out as "YYYY-MM-DD", built from the parts by hand so a day never shifts through a time zone.
const dayKey = (date: { year: number; month: number; day: number }): string =>
  `${String(date.year).padStart(4, "0")}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
const localToday = (): string => {
  const now = new Date();
  return dayKey({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
};
const LOCALE = "en-SG";
const fullDate = (date: DateValue): string => new Date(date.year, date.month - 1, date.day).toLocaleDateString(LOCALE, { dateStyle: "full" });
const monthTitle = new Intl.DateTimeFormat(LOCALE, { month: "long", year: "numeric" });

/** The month view inside DateButton's panel: a Today shortcut, month arrows and six weeks of days. */
function Calendar() {
  const api = useDatePickerContext();
  const today = parseDate(localToday());
  const start = api.visibleRange.start;
  const month = start.year * 12 + start.month;
  // A new month slides in from the side it comes from; the first one just appears.
  const [shown, setShown] = useState(month);
  const [direction, setDirection] = useState<"next" | "prev">();
  if (shown !== month) {
    setShown(month);
    setDirection(month > shown ? "next" : "prev");
  }
  const title = monthTitle.format(new Date(start.year, start.month - 1, 1));
  const todayOpen = !api.isUnavailable(today);
  const showingToday = start.year === today.year && start.month === today.month;
  const picked = api.value[0];
  const todayIdle = showingToday && (!todayOpen || (picked !== undefined && picked.compare(today) === 0));
  const goToToday = () => {
    if (todayIdle) return;
    if (todayOpen) api.setValue([today]);
    else api.setFocusedValue(today);
  };
  const titleId = useId();
  const grid = useRef<HTMLDivElement>(null);
  // Home and End go to the start and end of the week, skipping days that cannot be picked.
  const weekEdge = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Home" && event.key !== "End") return;
    const from = api.focusedValue;
    const weekday = new Date(from.year, from.month - 1, from.day).getDay();
    const step = event.key === "Home" ? 1 : -1;
    let target = from.add({ days: event.key === "Home" ? -weekday : 6 - weekday });
    for (let tries = 0; tries < 7 && api.isUnavailable(target); tries += 1) target = target.add({ days: step });
    event.preventDefault();
    event.stopPropagation();
    if (api.isUnavailable(target) || target.compare(from) === 0) return;
    api.setFocusedValue(target);
    requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>(`[data-part="table-cell-trigger"][data-value="${target.toString()}"]`)?.focus());
  };
  return (
    <section className="k-cal" aria-labelledby={titleId}>
      <div className="k-cal-header">
        <h2 id={titleId} className="k-cal-heading">
          <span key={month} className="k-cal-title" data-direction={direction}>
            {title}
          </span>
        </h2>
        <span className="k-sr-only" aria-live="polite">
          {direction ? title : ""}
        </span>
        <div className="k-cal-nav">
          <button type="button" className="k-cal-today" aria-disabled={todayIdle || undefined} aria-label={`Today, ${fullDate(today)}`} onClick={goToToday}>
            Today
          </button>
          <DatePicker.PrevTrigger className="k-cal-navbtn" aria-label="Previous month">
            <ChevronLeft size={16} strokeWidth={1.75} aria-hidden />
          </DatePicker.PrevTrigger>
          <DatePicker.NextTrigger className="k-cal-navbtn" aria-label="Next month">
            <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
          </DatePicker.NextTrigger>
        </div>
      </div>
      <DatePicker.View view="day" ref={grid} onKeyDownCapture={weekEdge}>
        <DatePicker.Table className="k-cal-table" aria-label={title}>
          <DatePicker.TableHead aria-hidden>
            <DatePicker.TableRow>
              {api.weekDays.map((day, index) => (
                <DatePicker.TableHeader key={index}>{day.short.slice(0, 2)}</DatePicker.TableHeader>
              ))}
            </DatePicker.TableRow>
          </DatePicker.TableHead>
          <DatePicker.TableBody key={month} className="k-cal-month" data-direction={direction}>
            {api.weeks.map((week, index) => (
              <DatePicker.TableRow key={index}>
                {week.map((day) => (
                  <DatePicker.TableCell key={dayKey(day)} value={day}>
                    <DatePicker.TableCellTrigger className="k-day" aria-label={fullDate(day)}>
                      <span className="k-day-number">{day.day}</span>
                    </DatePicker.TableCellTrigger>
                  </DatePicker.TableCell>
                ))}
              </DatePicker.TableRow>
            ))}
          </DatePicker.TableBody>
        </DatePicker.Table>
      </DatePicker.View>
    </section>
  );
}

/** A button that opens a calendar in a popover to pick a day. Dates go in and out as "YYYY-MM-DD" strings. */
export function DateButton({
  value,
  min,
  onChange,
  label,
  icon,
  size,
  className,
  children,
}: {
  value: string;
  min?: string;
  onChange: (date: string) => void;
  /** The button's accessible name. */
  label: string;
  icon?: ReactNode;
  size?: ButtonProps["size"];
  className?: string;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const strategy = useStrategy();
  // The panel is placed against the picker's "control". The button is both control and trigger, so they share an id.
  const anchorId = useId();
  // Closing from inside the panel (a day, Today, Escape) hands focus back to the button; a click elsewhere leaves it there.
  const close = () => {
    const fromInside = Boolean(document.activeElement?.closest('[data-scope="date-picker"][data-part="content"]'));
    setOpen(false);
    if (fromInside) window.setTimeout(() => document.getElementById(anchorId)?.focus(), 0);
  };
  // The viewer's own zone, so "today" and the days line up with the local calendar, as the app's dates do.
  const [timeZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  return (
    <DatePicker.Root
      unstyled
      ids={{ control: anchorId, trigger: anchorId }}
      value={[parseDate(value)]}
      min={min ? parseDate(min) : undefined}
      onValueChange={(details) => {
        const picked = details.value[0];
        if (picked) onChange(dayKey(picked));
        close();
      }}
      open={open}
      onOpenChange={(details) => (details.open ? setOpen(true) : close())}
      locale={LOCALE}
      timeZone={timeZone}
      startOfWeek={0}
      fixedWeeks
      outsideDaySelectable
      positioning={{ placement: "bottom-end", flip: ["top-end"], gutter: 6, overflowPadding: 10, strategy }}
      lazyMount
      unmountOnExit
    >
      <DatePicker.Trigger asChild aria-label={label}>
        <Button size={size} icon={icon} className={className}>
          {children}
        </Button>
      </DatePicker.Trigger>
      <Layer>
        <DatePicker.Positioner className="k-positioner">
          {/* A dialog, like the panel it replaces: the board's shortcuts stand aside while one is open. */}
          <DatePicker.Content className="k-pop k-calendar" role="dialog" aria-label="Choose a date">
            <Calendar />
          </DatePicker.Content>
        </DatePicker.Positioner>
      </Layer>
    </DatePicker.Root>
  );
}

// Identify actual popover ancestry even when content is portalled.
const PopoverParentContext = createContext("");

/**
 * A panel that opens from a button. `trigger` is the button, given as an element so it keeps its own
 * label and styles; `children` gets a function that closes the panel, for links inside it.
 */
export function Popover({
  trigger,
  children,
  align = "end",
  className,
  openOnHover = false,
}: {
  trigger: ReactNode;
  children: (close: () => void) => ReactNode;
  align?: "start" | "center" | "end";
  className?: string;
  /** Also open with a mouse; click, touch and keyboard keep their usual behaviour. */
  openOnHover?: boolean;
}) {
  const parentPopover = useContext(PopoverParentContext);
  const popoverId = useId();
  const [open, setOpen] = useState(false);
  const [hoverOpened, setHoverOpened] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const clearCloseTimer = () => {
    clearTimeout(closeTimer.current);
    closeTimer.current = undefined;
  };
  useEffect(() => () => clearTimeout(closeTimer.current), []);
  const hoverProps = openOnHover ? {
    onPointerEnter: (event: React.PointerEvent<HTMLElement>) => {
      if (event.pointerType !== "mouse") return;
      clearCloseTimer();
      if (!open) {
        setHoverOpened(true);
        setOpen(true);
      }
    },
    onPointerLeave: (event: React.PointerEvent<HTMLElement>) => {
      if (event.pointerType !== "mouse") return;
      // Focus can remain on a previously clicked chip. It must not pin a mouse
      // popover open. Allow time to cross the gap into the panel instead.
      clearCloseTimer();
      closeTimer.current = setTimeout(() => {
        setHoverOpened(true);
        setOpen(false);
      }, 150);
    },
  } : {};
  const strategy = useStrategy();
  return (
    <PopoverParentContext.Provider value={popoverId}>
      <ChakraPopover.Root
        unstyled
        open={open}
        autoFocus={!hoverOpened}
        restoreFocus={!hoverOpened}
        onRequestDismiss={(event) => {
          const closing = event.detail.targetLayer;
          // Zag treats later layers as nested. Adjacent hover cards briefly
          // overlap during their close delay, but are not parent and child.
          if (openOnHover && closing?.dataset.hoverPopover === "true" &&
              closing.dataset.popoverParent === parentPopover) {
            event.preventDefault();
          }
        }}
        onOpenChange={(details) => {
          clearCloseTimer();
          setHoverOpened(false);
          setOpen(details.open);
        }}
        positioning={{ placement: align === "center" ? "bottom" : `bottom-${align}`, flip: [align === "center" ? "top" : `top-${align}`], gutter: 6, overflowPadding: 10, strategy }}
        lazyMount
        unmountOnExit
      >
        <ChakraPopover.Trigger asChild {...hoverProps}>{trigger}</ChakraPopover.Trigger>
        <Layer>
          <ChakraPopover.Positioner className="k-positioner">
            <ChakraPopover.Content data-hover-popover={openOnHover || undefined} data-popover-parent={parentPopover} {...hoverProps} className={clsx("k-pop", className)}>{children(() => setOpen(false))}</ChakraPopover.Content>
          </ChakraPopover.Positioner>
        </Layer>
      </ChakraPopover.Root>
    </PopoverParentContext.Provider>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-line-strong bg-surface-2 px-1.5 py-0.5 font-sans text-[11px] font-medium text-ink-2">
      {children}
    </kbd>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-ink-2">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {label}
    </span>
  );
}

/** The text of children made only of text, such as `Could not load. {message}`. */
const plainText = (node: ReactNode): string | undefined => {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node) && node.every((part) => typeof part === "string" || typeof part === "number")) return node.join("");
  return undefined;
};

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  // Text children are the description; markup goes in the action row, under it.
  const description = plainText(children);
  const extra = action ?? (description === undefined ? children : undefined);
  return (
    <ChakraEmptyState.Root unstyled className="k-empty">
      {icon && (
        <ChakraEmptyState.Indicator className="k-empty-icon" aria-hidden>
          {icon}
        </ChakraEmptyState.Indicator>
      )}
      <ChakraEmptyState.Title className="k-empty-title">{title}</ChakraEmptyState.Title>
      <ChakraEmptyState.Description className="k-empty-description">{description ?? ""}</ChakraEmptyState.Description>
      {extra ? <div className="k-empty-action">{extra}</div> : null}
    </ChakraEmptyState.Root>
  );
}

const NOTICE_ICONS = { info: Info, warn: TriangleAlert, danger: CircleX, ok: Check };

/** Inline message for a problem: says what went wrong and offers the way out. */
export function Notice({ tone = "info", title, children, action }: { tone?: "info" | "warn" | "danger" | "ok"; title?: string; children?: ReactNode; action?: ReactNode }) {
  const Icon = NOTICE_ICONS[tone];
  // A message without a title reads as body text: plain text takes the title's place, in its normal weight.
  const text = title === undefined ? plainText(children) : undefined;
  const heading = title ?? text;
  const body = text === undefined ? children : undefined;
  const hasBody = body !== undefined && body !== null && body !== false && body !== "";
  return (
    <Alert.Root unstyled role={tone === "danger" ? "alert" : "status"} data-tone={tone} className="k-alert">
      <Alert.Indicator className="k-alert-icon">
        <Icon width={18} height={18} aria-hidden />
      </Alert.Indicator>
      <Alert.Content className="k-alert-copy">
        {heading ? <Alert.Title className={clsx("k-alert-title", title === undefined && "k-alert-plain")}>{heading}</Alert.Title> : null}
        {hasBody || action ? (
          <Alert.Description className={clsx("k-alert-description", title === undefined && "mt-0 text-[13px]")}>
            {body}
            {action && <span className="k-alert-actions">{action}</span>}
          </Alert.Description>
        ) : null}
      </Alert.Content>
    </Alert.Root>
  );
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Keeps Tab inside `ref` while mounted, closes on Escape, and returns focus to where it was. */
export function useModal(ref: React.RefObject<HTMLElement | null>, onClose: () => void, trap = true) {
  // Always call the latest onClose, even though the key listener is attached once.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const node = ref.current;
    if (trap) (node?.querySelector<HTMLElement>("[data-autofocus]") ?? node?.querySelector<HTMLElement>(FOCUSABLE))?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close.current();
      } else if (e.key === "Tab" && trap && node) {
        const items = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
        const first = items[0];
        const last = items.at(-1);
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      if (trap) previous?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

export function Dialog({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const content = useRef<HTMLDivElement>(null);
  const placed = useRef(false);
  // The focus trap selects the text of a field it focuses on open. The caret goes to the end instead, so typing adds to the text.
  const caretToEnd = (event: React.FocusEvent<HTMLDivElement>) => {
    if (placed.current) return;
    placed.current = true;
    const field = event.target;
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
    window.setTimeout(() => {
      try {
        if (document.activeElement === field) field.setSelectionRange(field.value.length, field.value.length);
      } catch {
        // some input types have no selection
      }
    }, 0);
  };
  return (
    // Callers mount the dialog to open it and unmount it to close, so it is always open and closes by asking.
    <ChakraDialog.Root
      unstyled
      open
      onOpenChange={(details) => !details.open && onClose()}
      initialFocusEl={() => content.current?.querySelector<HTMLElement>("[data-autofocus]") ?? null}
    >
      <Portal>
        <ChakraDialog.Backdrop className="k-backdrop" />
        <ChakraDialog.Positioner className="k-dialog-positioner">
          <ChakraDialog.Content ref={content} onFocusCapture={caretToEnd} className={clsx("k-dialog", wide && "k-dialog-wide")}>
            <LayerContext.Provider value={content}>
              <div className="k-dialog-header">
                <ChakraDialog.Title className="k-dialog-title">{title}</ChakraDialog.Title>
                <ChakraDialog.CloseTrigger className="k-dialog-close" aria-label="Close dialog">
                  <X size={16} strokeWidth={1.75} aria-hidden />
                </ChakraDialog.CloseTrigger>
              </div>
              <div className="k-dialog-body scroll-thin min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
              {footer && <footer className="k-dialog-footer flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3.5">{footer}</footer>}
            </LayerContext.Provider>
          </ChakraDialog.Content>
        </ChakraDialog.Positioner>
      </Portal>
    </ChakraDialog.Root>
  );
}

interface Toast {
  tone: "ok" | "danger" | "info";
  text: string;
  action?: { label: string; run: () => void };
}

const ToastContext = createContext<(toast: Toast) => void>(() => undefined);

/** `const toast = useToast(); toast({ tone: "ok", text: "Booked" })` */
export const useToast = () => useContext(ToastContext);

const TOAST_TYPES = { ok: "success", danger: "error", info: "info" } as const;
const TOAST_LABELS: Record<string, string> = { success: "Success", info: "Info", warning: "Warning", error: "Error", loading: "In progress" };
const TOAST_ICONS: Record<string, typeof Info> = { success: CircleCheck, info: Info, warning: TriangleAlert, error: CircleX };
/** How many toasts show at once. A new one sends the oldest away. */
const VISIBLE_TOASTS = 3;
// The toaster's focus shortcut is off, as before. An empty list would match every key, so this combination stands in for "none".
const NO_HOTKEY = ["altKey", "ctrlKey", "metaKey", "shiftKey", "F24"];

function ToastStack({ toaster }: { toaster: ToasterProps["toaster"] }) {
  const returnTo = useRef<HTMLElement | null>(null);

  /** Keyboard users land on the next toast; with none left they go back to where they were before the stack. */
  const handOff = (leaving: HTMLElement) => {
    window.setTimeout(() => {
      if (document.activeElement && document.activeElement !== document.body && leaving.contains(document.activeElement) === false) return;
      const next = [...(leaving.parentElement?.querySelectorAll<HTMLElement>('.k-toast[data-state="open"]') ?? [])].find((toast) => toast !== leaving);
      const target = next?.querySelector<HTMLElement>("button") ?? (returnTo.current?.isConnected ? returnTo.current : null);
      target?.focus();
    }, 0);
  };
  const leaveByKey = (event: ReactKeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (event.key === "Escape" || ((event.key === "Enter" || event.key === " ") && target.closest(".k-toast-close, .k-toast-action"))) handOff(event.currentTarget);
  };

  return (
    <Toaster
      toaster={toaster}
      className="k-toaster"
      aria-label="Notifications"
      onFocusCapture={(event) => {
        const from = event.relatedTarget;
        if (!(from instanceof Node) || !event.currentTarget.contains(from)) returnTo.current = from instanceof HTMLElement ? from : null;
      }}
    >
      {(toast) => {
        const type = toast.type ?? "info";
        const Icon = TOAST_ICONS[type];
        return (
          <ChakraToast.Root className="k-toast" onKeyDownCapture={leaveByKey}>
            <div className="k-toast-content">
              <span className="k-toast-icon" data-type={type} aria-hidden>
                {Icon && <Icon width={18} height={18} strokeWidth={1.75} />}
              </span>
              <div className="k-toast-copy">
                <span className="k-sr-only">{TOAST_LABELS[type]}: </span>
                <ChakraToast.Title className="k-toast-title">{toast.title}</ChakraToast.Title>
              </div>
              {toast.action && (
                <div className="k-toast-action-slot">
                  <ChakraToast.ActionTrigger className="k-toast-action">{toast.action.label}</ChakraToast.ActionTrigger>
                </div>
              )}
              <ChakraToast.CloseTrigger className="k-toast-close" aria-label="Dismiss notification">
                <X width={16} height={16} strokeWidth={1.75} aria-hidden />
              </ChakraToast.CloseTrigger>
            </div>
          </ChakraToast.Root>
        );
      }}
    </Toaster>
  );
}

/** Mount once around the app: the Chakra system the controls run on, and the toast stack behind `useToast`. */
export function KitProvider({ children }: { children: ReactNode }) {
  const [toaster] = useState(() =>
    createToaster({
      placement: "bottom",
      overlap: true,
      max: 8,
      gap: 12,
      offsets: { top: "1rem", bottom: "var(--toast-offset)", left: "0px", right: "0px" },
      hotkey: NO_HOTKEY,
      removeDelay: 200,
      pauseOnPageIdle: true,
    }),
  );
  // `push` never changes, so effects that list `useToast()` as a dependency do not run again.
  const push = useCallback(
    (t: Toast) => {
      for (const old of toaster.getVisibleToasts().slice(VISIBLE_TOASTS - 1)) toaster.dismiss(old.id);
      const action = t.action;
      toaster.create({
        type: TOAST_TYPES[t.tone],
        title: t.text,
        action: action ? { label: action.label, onClick: () => action.run() } : undefined,
        duration: action ? 9000 : 5000,
      });
    },
    [toaster],
  );
  return (
    <ChakraProvider value={system}>
      <ToastContext.Provider value={push}>
        {children}
        <ToastStack toaster={toaster} />
      </ToastContext.Provider>
    </ChakraProvider>
  );
}

/** The FBS Remix mark. It is drawn inline because the board's frame cannot load separate files. */
export function Logo({ className }: { className?: string }) {
  return <span aria-hidden className={clsx("block shrink-0 [&>svg]:size-full", className)} dangerouslySetInnerHTML={{ __html: logoSvg }} />;
}

/** Track the previous choice within each mounted row of buttons. */
const previousChoices = new WeakMap<Element, Map<string, Element>>();

export function SlidingHighlight({ group, className }: { group: string; className: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const pill = ref.current;
    const button = pill?.parentElement;
    const row = button?.parentElement;
    if (!pill || !button || !row) return;
    const choices = previousChoices.get(row) ?? new Map<string, Element>();
    const previous = choices.get(group);
    choices.set(group, button);
    previousChoices.set(row, choices);
    if (!previous || previous === button || previous.parentElement !== row || byKeyboard() ||
        matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const before = previous.getBoundingClientRect();
    const after = button.getBoundingClientRect();
    if (!before.width || !after.width) return;
    pill.style.setProperty("--pill-x", `${before.left - after.left}px`);
    pill.style.setProperty("--pill-width", String(before.width / after.width));
    pill.classList.add("k-pill-slide");
  }, [group]);
  return <span ref={ref} aria-hidden className={clsx("absolute inset-0 -z-10", className)} style={{ borderRadius: "inherit" }} />;
}
