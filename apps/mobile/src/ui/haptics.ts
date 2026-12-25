import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const run = (work: () => Promise<void>) => {
  if (Platform.OS !== 'web') work().catch(() => {});
};
export const haptic = {
  tap: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  press: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  select: () => run(() => Haptics.selectionAsync()),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
};
