import { Image, Text, View } from "nsh";
import { Button } from "nsh/base";
import type { JSX } from "nsh";
import type { ContinueWatchingItem, MediaItem } from "../../domain/entities/media";
import { formatDuration } from "../utils/formatters";
import { RatingPill } from "./uiPrimitives";

export function PosterCard(props: {
  item: MediaItem;
  posterUrl: string;
  width?: number;
  onPress: () => void;
}): JSX.Element {
  const cardWidth = props.width ?? 156;
  const posterHeight = Math.round(cardWidth * 1.48);
  const resTag = props.item.mediaStream?.resolutions?.[0];

  return (
    <Button
      class="rounded-xl p-1.5 hover:bg-secondary/70 active:bg-secondary"
      style={{ width: cardWidth + 12, gap: 8 }}
      onPress={props.onPress}
    >
      <View
        class="rounded-lg bg-secondary border border-border overflow-hidden"
        style={{ width: cardWidth, height: posterHeight, position: "relative" }}
      >
        <If
          when={props.posterUrl.length > 0}
          else={
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 12 }}>
              <Text class="text-muted-foreground font-semibold" style={{ fontSize: 13, textAlign: "center" }}>
                {props.item.title}
              </Text>
            </View>
          }
        >
          <Image
            src={props.posterUrl}
            style={{ width: cardWidth, height: posterHeight, resizeMode: "cover" }}
          />
        </If>

        <View style={{ position: "absolute", top: 6, left: 6, flexDirection: "row", gap: 4 }}>
          <If when={Boolean(resTag)}>
            <View
              class="px-1.5 py-0.5 rounded"
              style={{ backgroundColor: "rgba(8, 145, 178, 0.9)" }}
            >
              <Text style={{ color: "#F8FAFC", fontSize: 10, fontWeight: "700" }}>
                {resTag}
              </Text>
            </View>
          </If>
          <If when={props.item.isWatched}>
            <View
              class="px-1.5 py-0.5 rounded"
              style={{ backgroundColor: "rgba(16, 185, 129, 0.9)" }}
            >
              <Text style={{ color: "#022C22", fontSize: 10, fontWeight: "700" }}>
                已看
              </Text>
            </View>
          </If>
        </View>

        <View style={{ position: "absolute", bottom: 6, right: 6 }}>
          <RatingPill score={props.item.voteAverage} />
        </View>
      </View>

      <View style={{ width: cardWidth, gap: 2 }}>
        <Text
          class="text-foreground font-semibold"
          style={{ fontSize: 13 }}
          numberOfLines={1}
        >
          {props.item.title}
        </Text>
        <Text
          class="text-muted-foreground"
          style={{ fontSize: 11 }}
          numberOfLines={1}
        >
          {props.item.subtitleText}
        </Text>
      </View>
    </Button>
  );
}

export function ContinueWatchingCard(props: {
  item: ContinueWatchingItem;
  posterUrl: string;
  onPress: () => void;
}): JSX.Element {
  const width = 236;
  const height = 136;
  const pct = Math.round(props.item.progressRatio * 100);

  return (
    <Button
      class="rounded-xl p-1.5 hover:bg-secondary/70 active:bg-secondary"
      style={{ width: width + 12, gap: 8 }}
      onPress={props.onPress}
    >
      <View
        class="rounded-lg bg-secondary border border-border overflow-hidden"
        style={{ width, height, position: "relative" }}
      >
        <If
          when={props.posterUrl.length > 0}
          else={
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 12 }}>
              <Text class="text-muted-foreground font-semibold" style={{ fontSize: 13 }}>
                {props.item.displayTitle}
              </Text>
            </View>
          }
        >
          <Image
            src={props.posterUrl}
            style={{ width, height, resizeMode: "cover" }}
          />
        </If>

        <View
          style={{
            position: "absolute",
            bottom: 8,
            left: 8,
            right: 8,
            gap: 4,
          }}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View
              class="px-2 py-0.5 rounded"
              style={{ backgroundColor: "rgba(6, 13, 23, 0.82)" }}
            >
              <Text style={{ color: "#22D3EE", fontSize: 10, fontWeight: "700" }}>
                ▶ {formatDuration(props.item.watchedSeconds)} / {formatDuration(props.item.durationSeconds)}
              </Text>
            </View>
          </View>
          <View
            style={{
              height: 4,
              borderRadius: 2,
              backgroundColor: "rgba(255,255,255,0.22)",
              overflow: "hidden",
            }}
          >
            <View
              style={{
                width: `${Math.max(4, pct)}%`,
                height: 4,
                backgroundColor: "#22D3EE",
              }}
            />
          </View>
        </View>
      </View>

      <View style={{ width, gap: 2 }}>
        <Text class="text-foreground font-semibold" style={{ fontSize: 13 }} numberOfLines={1}>
          {props.item.displayTitle}
        </Text>
        <Text class="text-muted-foreground" style={{ fontSize: 11 }} numberOfLines={1}>
          {props.item.subtitleText}
        </Text>
      </View>
    </Button>
  );
}
