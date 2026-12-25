import { Redirect } from 'expo-router';
import { useSession } from '@/lib/session';

/** Bilinmeyen ya da artık geçersiz bağlantılar, oturumun durumuna uyan ilk ekrana döner. */
export default function NotFound() {
  const { status } = useSession();
  return <Redirect href={status === 'in' ? '/' : status === 'new' ? '/tanisma' : '/giris'} />;
}
