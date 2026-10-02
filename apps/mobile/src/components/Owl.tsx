import { useEffect, useState } from "react";
import { Animated, Easing, type ViewStyle } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, Path, Polygon, RadialGradient, Rect, Stop, Text as SvgText } from "react-native-svg";

export type OwlPose = "idle" | "thinking" | "happy" | "sleep";

/**
 * The IELTS Water owl from the website (apps/web/src/components/tutor/
 * TutorOwl.tsx), redrawn with react-native-svg: graduation cap, round
 * glasses, IELTS hoodie and book. Poses change the eyes; the wrapper bobs
 * gently (faster while thinking).
 */
export function Owl({ size = 72, pose = "idle", animated = true, style }: { size?: number; pose?: OwlPose; animated?: boolean; style?: ViewStyle }) {
  // useState, not useRef: the value is read during render (interpolate).
  const [bob] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!animated || pose === "sleep") {
      bob.setValue(0);
      return;
    }
    const duration = pose === "thinking" ? 450 : 1400;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [animated, pose, bob]);

  const translateY = bob.interpolate({ inputRange: [0, 1], outputRange: [0, pose === "thinking" ? -2 : -5] });
  const closed = pose === "happy" || pose === "sleep";

  return (
    <Animated.View style={[{ width: size, height: size * 1.1, transform: [{ translateY }] }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 120 132">
        <Defs>
          <RadialGradient id="owlBody" cx="45%" cy="35%" r="70%">
            <Stop offset="0%" stopColor="#7d8cc0" />
            <Stop offset="100%" stopColor="#4a5891" />
          </RadialGradient>
          <RadialGradient id="owlFace" cx="50%" cy="40%" r="65%">
            <Stop offset="0%" stopColor="#f4f2fa" />
            <Stop offset="100%" stopColor="#d9dbeb" />
          </RadialGradient>
        </Defs>
        <Ellipse cx="47" cy="124" rx="7" ry="3.5" fill="#f5a524" />
        <Ellipse cx="73" cy="124" rx="7" ry="3.5" fill="#f5a524" />
        <Ellipse cx="60" cy="80" rx="41" ry="44" fill="url(#owlBody)" />
        <Ellipse cx="60" cy="66" rx="33" ry="25" fill="url(#owlFace)" />
        <Path d="M21 97 Q60 114 99 97 L100 116 Q60 133 20 116 Z" fill="#273369" />
        <SvgText x="76" y="118" fontSize="6.5" fontWeight="800" fill="#c9d2f5">
          IELTS
        </SvgText>
        <Ellipse cx="97" cy="96" rx="9" ry="17" transform="rotate(-18 97 96)" fill="#43518a" />
        <G transform="rotate(-8 43 106)">
          <Rect x="31" y="92" width="25" height="29" rx="3" fill="#2f55d4" />
          <Rect x="53" y="94" width="3" height="26" rx="1" fill="#e9edfb" />
          <SvgText x="34" y="110" fontSize="6.5" fontWeight="800" fill="#ffffff">
            IELTS
          </SvgText>
        </G>
        <Ellipse cx="29" cy="102" rx="8" ry="14" transform="rotate(20 29 102)" fill="#43518a" />
        <Ellipse cx="33" cy="78" rx="5" ry="3" fill="#f2a7b6" opacity={0.45} />
        <Ellipse cx="87" cy="78" rx="5" ry="3" fill="#f2a7b6" opacity={0.45} />
        <Circle cx="44" cy="64" r="12.5" fill="#ffffff" />
        <Circle cx="76" cy="64" r="12.5" fill="#ffffff" />
        {closed ? (
          <G fill="none" stroke="#2a1a10" strokeWidth={3} strokeLinecap="round">
            {pose === "happy" ? (
              <>
                <Path d="M37 66 Q44 58 51 66" />
                <Path d="M69 66 Q76 58 83 66" />
              </>
            ) : (
              <>
                <Path d="M37 65 Q44 69 51 65" />
                <Path d="M69 65 Q76 69 83 65" />
              </>
            )}
          </G>
        ) : (
          <G transform={pose === "thinking" ? "translate(-2.5 -3.5)" : undefined}>
            <Circle cx="44" cy="65" r="7.5" fill="#5a3418" />
            <Circle cx="44" cy="65" r="4.5" fill="#160b05" />
            <Circle cx="47" cy="62" r="2.4" fill="#ffffff" />
            <Circle cx="76" cy="65" r="7.5" fill="#5a3418" />
            <Circle cx="76" cy="65" r="4.5" fill="#160b05" />
            <Circle cx="79" cy="62" r="2.4" fill="#ffffff" />
          </G>
        )}
        <G fill="none" stroke="#1b2140" strokeWidth={3}>
          <Circle cx="44" cy="64" r="14.5" />
          <Circle cx="76" cy="64" r="14.5" />
          <Path d="M58.5 62 Q60 59.5 61.5 62" />
        </G>
        <Path d="M55.5 73 Q60 71 64.5 73 L60 81 Z" fill="#f5a524" />
        <Path d="M33 33 Q60 47 87 33 L87 42 Q60 55 33 42 Z" fill="#222c5e" />
        <Polygon points="60,13 102,26 60,39 18,26" fill="#1d2652" />
        <Path d="M60 26 L95 30 L96 45" fill="none" stroke="#f5b335" strokeWidth={2} strokeLinecap="round" />
        <Rect x="93.5" y="44" width="5" height="8" rx="2" fill="#f5b335" />
        <Circle cx="60" cy="26" r="2.5" fill="#f5b335" />
      </Svg>
    </Animated.View>
  );
}
