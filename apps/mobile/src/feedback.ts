import AsyncStorage from "@react-native-async-storage/async-storage";
import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";

const SOUND_PREFERENCE_KEY = "stes_sound_enabled";

let soundEnabled = true;
let initialized = false;
let popSound: Audio.Sound | null = null;
let successSound: Audio.Sound | null = null;

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

/**
 * Load the shop feedback sounds once and remember the user's preference.
 * Safe to call from both the client and standalone shells.
 */
export async function initFeedback(): Promise<void> {
  if (initialized) return;
  initialized = true;

  try {
    const saved = await AsyncStorage.getItem(SOUND_PREFERENCE_KEY);
    if (saved !== null) soundEnabled = saved === "true";
  } catch {
    // default to sound on
  }

  try {
    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
      staysActiveInBackground: false,
    });

    const [pop, success] = await Promise.all([
      Audio.Sound.createAsync(require("../assets/sounds/pop.wav"), { volume: 0.55 }),
      Audio.Sound.createAsync(require("../assets/sounds/success.wav"), { volume: 0.7 }),
    ]);
    popSound = pop.sound;
    successSound = success.sound;
  } catch {
    // Feedback must never block selling; the UI still gives visual confirmation.
    popSound = null;
    successSound = null;
  }
}

export async function setSoundEnabled(value: boolean): Promise<void> {
  soundEnabled = value;
  try {
    await AsyncStorage.setItem(SOUND_PREFERENCE_KEY, value ? "true" : "false");
  } catch {
    // preference is best-effort only
  }
}

/** A light tap for adding a product or unit to the sale. */
export async function feedbackPop(): Promise<void> {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  if (!soundEnabled || !popSound) return;
  try {
    await popSound.replayAsync();
  } catch {
    // ignore playback failures
  }
}

/** A richer confirmation for a completed sale. */
export async function feedbackSuccess(): Promise<void> {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  if (!soundEnabled || !successSound) return;
  try {
    await successSound.replayAsync();
  } catch {
    // ignore playback failures
  }
}

/** Optional warning feedback, used for out-of-stock or invalid actions. */
export async function feedbackWarning(): Promise<void> {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
}
