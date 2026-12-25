import { REPORT_REASONS } from '@wimble/shared';
import { Ban, Flag } from '@/ui/icons';
import { api } from '@/lib/api';
import { useAttempt, useOverlay, type SheetAction } from '@/ui/Overlay';

/** Engelle ve şikâyet et: her profilde, sohbette ve sandalyede aynı iki seçenek. */
export function useSafety() {
  const { sheet, toast } = useOverlay();
  const attempt = useAttempt();
  return (person: { id: string; name: string }, onDone: () => void, roomId?: string): SheetAction[] => [
    {
      label: 'Şikâyet et', icon: Flag,
      onPress: () => sheet({
        title: `${person.name} hakkında ne oldu?`,
        text: 'Son yazışmalarınız incelemeye eklenir. Şikâyetini kimin yaptığını söylemeyiz, bu kişi seni artık göremez.',
        actions: REPORT_REASONS.map((r) => ({
          label: r.label,
          onPress: () => attempt(async () => {
            await api.report(person.id, r.id, roomId);
            toast('Şikâyetin alındı. Birbirinizi artık görmeyeceksiniz.');
            onDone();
          }),
        })),
      }),
    },
    {
      label: 'Engelle', icon: Ban, danger: true,
      onPress: () => sheet({
        title: `${person.name} engellensin mi?`,
        text: roomId
          ? 'Birbirinizi artık görmezsiniz ve aynı masada oturamazsınız. Oda senin değilse masadan sen kalkarsın.'
          : 'Birbirinizi artık görmezsiniz, varsa sohbetiniz biter. 30 gün boyunca Biten sohbetler’den yine şikâyet edebilirsin.',
        actions: [{
          label: 'Engelle', danger: true,
          onPress: () => attempt(async () => {
            await api.block(person.id);
            toast(`${person.name} engellendi.`);
            onDone();
          }),
        }],
      }),
    },
  ];
}
