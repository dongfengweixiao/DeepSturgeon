import { computed, signal } from "nsh";

export type AppRoute =
  | { readonly name: "login" }
  | { readonly name: "home" }
  | {
      readonly name: "library";
      readonly guid?: string;
      readonly title?: string;
      readonly category?: string;
    }
  | { readonly name: "search"; readonly initialQuery?: string }
  | { readonly name: "favorites" }
  | { readonly name: "movie"; readonly guid: string }
  | { readonly name: "tv"; readonly guid: string }
  | { readonly name: "person"; readonly guid: string }
  | {
      readonly name: "player";
      readonly guid: string;
      readonly mediaGuid?: string;
      readonly audioGuid?: string;
      readonly subtitleGuid?: string;
    }
  | { readonly name: "settings" };

export class AppRouter {
  private readonly stack = signal<readonly AppRoute[]>([{ name: "login" }]);

  readonly current = computed<AppRoute>(() => {
    const list = this.stack();
    return list[list.length - 1] ?? { name: "login" };
  });

  readonly canGoBack = computed<boolean>(() => this.stack().length > 1);

  push(route: AppRoute): void {
    this.stack.update((prev) => {
      const next = [...prev, route];
      return next.length > 24 ? next.slice(next.length - 24) : next;
    });
  }

  replace(route: AppRoute): void {
    this.stack.update((prev) => {
      if (prev.length === 0) return [route];
      return [...prev.slice(0, prev.length - 1), route];
    });
  }

  reset(route: AppRoute): void {
    this.stack.set([route]);
  }

  back(): void {
    this.stack.update((prev) => (prev.length > 1 ? prev.slice(0, prev.length - 1) : prev));
  }

  openMediaItem(guid: string, type: string): void {
    if (type === "TV" || type === "Season") {
      this.push({ name: "tv", guid });
    } else if (type === "Episode") {
      this.push({ name: "player", guid });
    } else {
      this.push({ name: "movie", guid });
    }
  }
}
