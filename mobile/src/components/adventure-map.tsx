import { router } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { t } from "@/lib/i18n";
import { color, font, themed } from "@/lib/theme";
import type { ChapterItem } from "@/lib/types";
import { Icon, T } from "./ui";

const STEP = 148;
const NODE = 78;

/** Chapters along a winding ribbon. The travelled part is solid, and the rest waits in white. */
export function AdventureMap({ chapters }: { chapters: ChapterItem[] }) {
  const [width, setWidth] = useState(0);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const reach = chapters.findLastIndex((c) => c.status !== "locked");
  const amplitude = Math.min(width * 0.27, 130);
  const x = (i: number) => width / 2 + Math.sin(i * 1.15 - 0.9) * amplitude;
  const y = (i: number) => 60 + i * STEP;
  const path = (to: number) => {
    let d = `M ${x(0)} ${y(0)}`;
    for (let i = 1; i <= to; i++) d += ` C ${x(i - 1)} ${y(i - 1) + STEP * 0.55}, ${x(i)} ${y(i) - STEP * 0.55}, ${x(i)} ${y(i)}`;
    return d;
  };
  useEffect(() => {
    if (width) scroller.current?.scrollTo({ y: Math.max(0, 60 + reach * STEP - 220), animated: false });
  }, [reach, width]);
  const height = y(chapters.length - 1) + 130;
  return (
    <ScrollView ref={scroller} style={{ flex: 1, marginHorizontal: -20, marginTop: 8 }} showsVerticalScrollIndicator={false} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width ? (
        <View style={{ height }}>
          <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Path d={path(chapters.length - 1)} stroke={color.road} strokeWidth={26} strokeLinecap="round" fill="none" />
            {reach > 0 ? <Path d={path(reach)} stroke={color.ribbon} strokeWidth={26} strokeLinecap="round" fill="none" /> : null}
            {reach > 0 ? <Path d={path(reach)} stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={2} strokeDasharray="7 7" fill="none" /> : null}
          </Svg>
          {chapters.map((c, i) => <Node key={c.id} chapter={c} current={i === reach && c.status !== "completed"} x={x(i)} y={y(i)} width={width} />)}
        </View>
      ) : null}
    </ScrollView>
  );
}

function Node({ chapter: c, current, x, y, width }: { chapter: ChapterItem; current: boolean; x: number; y: number; width: number }) {
  const locked = c.status === "locked";
  const done = c.status === "completed";
  const [shake] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!current) return;
    let loop: Animated.CompositeAnimation | undefined;
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce || !live) return;
      loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true }));
      loop.start();
    });
    return () => { live = false; loop?.stop(); };
  }, [current, pulse]);
  const press = () => {
    if (!locked) return router.push({ pathname: "/chapter/[id]", params: { id: c.id } });
    Animated.sequence([6, -6, 4, 0].map((toValue) => Animated.timing(shake, { toValue, duration: 60, useNativeDriver: true }))).start();
  };
  // The label goes on whichever side has more room.
  const left = x > width / 2;
  const room = (left ? x : width - x) - NODE / 2 - 24;
  const state = locked ? t("Locked. Finish the previous chapter first.") : done ? `${t("Completed")}, ${t("{n} of 3 stars", { n: c.stars })}` : t("{n} of {of} wins", { n: Math.min(c.completedGames.length, c.gamesNeeded), of: c.gamesNeeded });
  return (
    <>
      {current ? <Animated.View pointerEvents="none" style={[st.pulse, { left: x - NODE / 2, top: y - NODE / 2, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.55] }) }] }]} /> : null}
      <Animated.View style={{ position: "absolute", left: x - NODE / 2, top: y - NODE / 2, transform: [{ translateX: shake }] }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t("Chapter {n}", { n: c.chapterNumber })}, ${c.title}. ${state}`} accessibilityState={{ disabled: locked }} onPress={press}
          style={({ pressed }) => [st.node, { backgroundColor: locked ? color.faint : done ? color.gold : color.ribbon, borderColor: locked ? color.line : "#FFFFFF" }, pressed && { transform: [{ scale: 0.94 }] }]}>
          {locked ? <Icon name="lock" size={28} tint={color.soft} /> : <Text maxFontSizeMultiplier={1.1} style={[st.number, { color: done ? color.onGold : "#FFFFFF" }]}>{c.chapterNumber}</Text>}
        </Pressable>
        {done ? <View style={st.stars}>{[1, 2, 3].map((n) => <Icon key={n} name={n <= c.stars ? "star" : "star-outline"} size={20} tint={color.ink} />)}</View> : null}
      </Animated.View>
      <View pointerEvents="none" style={[st.label, { width: room, top: y - 26 }, left ? { left: 16, alignItems: "flex-end" } : { right: 16 }]}>
        <T kind="strong" numberOfLines={2} style={{ lineHeight: 20, textAlign: left ? "right" : "left", color: locked ? color.soft : color.ink }}>{c.title}</T>
        {!locked && !done ? <T kind="small" style={{ color: color.ink }}>{state}</T> : null}
      </View>
    </>
  );
}
const st = themed(() => ({
  node: { width: NODE, height: NODE, borderRadius: NODE / 2, borderWidth: 5, alignItems: "center", justifyContent: "center" },
  number: { fontFamily: font.heavy, fontSize: 32, lineHeight: 42 },
  pulse: { position: "absolute", width: NODE, height: NODE, borderRadius: NODE / 2, backgroundColor: color.ribbon },
  stars: { flexDirection: "row", justifyContent: "center", backgroundColor: color.card, borderRadius: 10, marginTop: -10, alignSelf: "center", paddingHorizontal: 4 },
  label: { position: "absolute", minHeight: 52, justifyContent: "center" },
}));
