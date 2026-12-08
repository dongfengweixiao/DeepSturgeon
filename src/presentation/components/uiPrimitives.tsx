import { Text, View } from "nsh";
import { Button, Input } from "nsh/base";
import type { JSX } from "nsh";
import type { ToastMessage } from "../state/appStore";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export function ActionButton(props: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  busy?: boolean;
  small?: boolean;
  testID?: string;
}): JSX.Element {
  const variant = props.variant ?? "primary";
  const baseClass = props.small
    ? "px-3 py-1.5 rounded-lg items-center justify-center flex-row"
    : "px-4 py-2.5 rounded-lg items-center justify-center flex-row";

  const bgClass =
    variant === "primary"
      ? "bg-primary hover:bg-primary/90 active:bg-primary/80 disabled:opacity-50"
      : variant === "danger"
        ? "bg-destructive hover:bg-destructive/90 active:bg-destructive/80 disabled:opacity-50"
        : variant === "secondary"
          ? "bg-secondary border border-border hover:bg-accent active:bg-accent/80 disabled:opacity-50"
          : "bg-transparent hover:bg-secondary/70 active:bg-secondary disabled:opacity-50";

  const textClass =
    variant === "primary"
      ? "text-primary-foreground font-semibold"
      : variant === "danger"
        ? "text-destructive-foreground font-semibold"
        : "text-foreground font-medium";

  return (
    <Button
      class={`${baseClass} ${bgClass}`}
      disabled={props.disabled || props.busy}
      busy={props.busy}
      testID={props.testID}
      onPress={props.onPress}
    >
      <Text
        class={textClass}
        style={{ fontSize: props.small ? 12 : 14 }}
      >
        {props.busy ? "处理中…" : props.label}
      </Text>
    </Button>
  );
}

export function FieldInput(props: {
  label: string;
  value: string;
  placeholder?: string;
  masked?: boolean;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  testID?: string;
}): JSX.Element {
  return (
    <View style={{ gap: 6 }}>
      <Text class="text-muted-foreground font-medium" style={{ fontSize: 12 }}>
        {props.label}
      </Text>
      <Input
        class="bg-secondary/80 text-foreground border border-border rounded-lg px-3 py-2.5"
        style={{ fontSize: 14 }}
        value={props.value}
        placeholder={props.placeholder}
        masked={props.masked}
        testID={props.testID}
        onChange={(e) => props.onChange(e.value)}
        onSubmit={props.onSubmit ? () => props.onSubmit?.() : undefined}
      />
    </View>
  );
}

export function TagChip(props: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
}): JSX.Element {
  if (!props.onPress) {
    return (
      <View class="px-2.5 py-1 rounded-full bg-secondary border border-border">
        <Text class="text-secondary-foreground" style={{ fontSize: 12 }}>
          {props.label}
        </Text>
      </View>
    );
  }
  return (
    <Button
      selected={props.selected}
      class={
        props.selected
          ? "px-3 py-1 rounded-full bg-primary"
          : "px-3 py-1 rounded-full bg-secondary border border-border hover:bg-accent"
      }
      onPress={props.onPress}
    >
      <Text
        class={props.selected ? "text-primary-foreground font-semibold" : "text-secondary-foreground"}
        style={{ fontSize: 12 }}
      >
        {props.label}
      </Text>
    </Button>
  );
}

export function RatingPill(props: { score?: string | null }): JSX.Element {
  const numeric = props.score ? Number(props.score) : 0;
  if (!props.score || !Number.isFinite(numeric) || numeric <= 0) {
    return <View />;
  }
  return (
    <View
      class="px-2 py-0.5 rounded-md"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.85)" }}
    >
      <Text style={{ color: "#FBBF24", fontSize: 11, fontWeight: "700" }}>
        ★ {numeric.toFixed(1)}
      </Text>
    </View>
  );
}

export function LoadingView(props: { message?: string }): JSX.Element {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 10 }}>
      <View class="px-4 py-2 rounded-full bg-secondary border border-border">
        <Text class="text-primary font-semibold" style={{ fontSize: 13 }}>
          潜鲟正在下潜加载…
        </Text>
      </View>
      <Text class="text-muted-foreground" style={{ fontSize: 13 }}>
        {props.message ?? "正在与飞牛影视服务端同步数据"}
      </Text>
    </View>
  );
}

export function EmptyView(props: {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}): JSX.Element {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 40, gap: 12 }}>
      <Text class="text-foreground font-semibold" style={{ fontSize: 16 }}>
        {props.title}
      </Text>
      <If when={Boolean(props.description)}>
        <Text class="text-muted-foreground" style={{ fontSize: 13, textAlign: "center" }}>
          {props.description}
        </Text>
      </If>
      <If when={Boolean(props.actionLabel && props.onAction)}>
        <ActionButton
          label={props.actionLabel ?? ""}
          variant="secondary"
          onPress={() => props.onAction?.()}
        />
      </If>
    </View>
  );
}

export function ToastBanner(props: { toast: ToastMessage | null }): JSX.Element {
  return (
    <If when={props.toast}>
      {(t) => {
        const bg =
          t().kind === "error"
            ? "#9F1239"
            : t().kind === "success"
              ? "#0E7490"
              : "#1E293B";
        return (
          <View
            style={{
              position: "absolute",
              bottom: 24,
              right: 24,
              backgroundColor: bg,
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.16)",
              maxWidth: 420,
            }}
          >
            <Text style={{ color: "#F8FAFC", fontSize: 13, fontWeight: "500" }}>
              {t().text}
            </Text>
          </View>
        );
      }}
    </If>
  );
}
