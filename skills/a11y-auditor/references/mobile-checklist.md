# Mobile checklist


## React Native / Expo
- Perceivable: `<Image>` has `accessible` + meaningful `accessibilityLabel`; decorative uses `accessibilityElementsHidden` (iOS) / `importantForAccessibility="no"` (Android). Icon buttons have `accessibilityLabel` + `accessibilityRole="button"`. Color not the only state signal. Contrast ≥ 4.5:1 normal, ≥ 3:1 large. Text scales with system font size (don't defeat `allowFontScaling`).
- Operable: touchables (`Pressable`, `Touchable*`) ≥ 44×44 pt (iOS) / 48×48 dp (Android). Custom gestures have a single-tap alternative. Timed interactions can be extended or disabled. Animations respect `AccessibilityInfo.isReduceMotionEnabled()`.
- Understandable: correct `accessibilityRole` (`button`, `link`, `header`, `image`, `text`, `checkbox`, `radio`, `tab`, `none`). `accessibilityState` reflects `{ disabled, selected, checked, busy, expanded }`. `accessibilityHint` clarifies non-obvious actions without repeating the label. Inputs labeled (`accessibilityLabelledBy` RN 0.71+ or grouped label + input). Errors announced via `AccessibilityInfo.announceForAccessibility()`.
- Robust: modals use `accessibilityViewIsModal`; focus scope managed with `importantForAccessibility` / `accessibilityElementsHidden`. No `pointerEvents="none"` on screen-reader-reachable elements. Recommend manual VoiceOver/TalkBack testing.

## Swift (iOS)
- Informative views: `isAccessibilityElement = true` + meaningful `accessibilityLabel`.
- Correct `accessibilityTraits` (`.button`, `.header`, `.link`, `.image`, `.selected`, `.notEnabled`); `accessibilityHint` describes the result.
- Dynamic Type: `UIFont.preferredFont(forTextStyle:)` + `adjustsFontForContentSizeCategory = true`.
- Targets ≥ 44×44 pt. Respect `UIAccessibility.isReduceMotionEnabled`. Gesture-only actions also exposed via `UIAccessibilityCustomAction`.

## Kotlin (Android)
- Interactive views have `contentDescription`; decorative set `importantForAccessibility` explicitly.
- Custom roles/actions and `AccessibilityNodeInfo` via `ViewCompat.setAccessibilityDelegate`.
- Targets ≥ 48×48 dp. Reduce motion: honor `Settings.Global.TRANSITION_ANIMATION_SCALE == 0`.

