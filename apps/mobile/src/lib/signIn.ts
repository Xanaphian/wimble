import * as AppleAuthentication from 'expo-apple-authentication';
import { AuthRequest, exchangeCodeAsync, makeRedirectUri, ResponseType, type DiscoveryDocument } from 'expo-auth-session';
import { randomUUID } from 'expo-crypto';
import { maybeCompleteAuthSession } from 'expo-web-browser';
import { Platform } from 'react-native';
import * as passkeys from 'react-native-passkeys';
import { api, ApiError, isDemo } from './api';

// Web'de Google penceresi bu sayfaya geri döner; pencereyi kapatıp yanıtı asıl sayfaya iletir.
// Önizleme gömülü bir sayfada açılır ve tarayıcı deposuna erişemez.
if (!isDemo) maybeCompleteAuthSession();

/** Kişi vazgeçerse null döner; vazgeçmek hata değildir. */
type Result = Promise<string | null>;

const googleClientId = Platform.select({
  ios: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  android: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
  default: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
});
const googleEndpoints: DiscoveryDocument = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
};
const notOpen = (name: string) => new ApiError(503, `${name} ile giriş henüz açılmadı. Telefon numaranla devam et.`);

export async function signInWithGoogle(): Result {
  if (!googleClientId) throw notOpen('Google');
  const web = Platform.OS === 'web';
  const redirectUri = makeRedirectUri({ native: 'app.wimble:/oauthredirect' });
  const request = new AuthRequest({
    clientId: googleClientId, redirectUri, scopes: ['openid'],
    ...(web ? { responseType: ResponseType.IdToken, usePKCE: false, extraParams: { nonce: randomUUID() } } : { responseType: ResponseType.Code }),
  });
  const answer = await request.promptAsync(googleEndpoints);
  if (answer.type === 'cancel' || answer.type === 'dismiss') return null;
  if (answer.type !== 'success') throw new ApiError(401, 'Google girişi tamamlanamadı. Yeniden dene.');
  const idToken = web ? answer.params.id_token : (await exchangeCodeAsync(
    { clientId: googleClientId, code: answer.params.code!, redirectUri, extraParams: { code_verifier: request.codeVerifier! } }, googleEndpoints,
  )).idToken;
  if (!idToken) throw new ApiError(401, 'Google girişi tamamlanamadı. Yeniden dene.');
  return (await api.signInWith('google', idToken)).token;
}

export async function signInWithApple(): Result {
  if (Platform.OS !== 'ios' || !(await AppleAuthentication.isAvailableAsync())) throw notOpen('Bu cihazda Apple');
  try {
    const { identityToken } = await AppleAuthentication.signInAsync();
    if (!identityToken) throw new ApiError(401, 'Apple girişi tamamlanamadı. Yeniden dene.');
    return (await api.signInWith('apple', identityToken)).token;
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return null;
    throw error instanceof ApiError ? error : new ApiError(401, 'Apple girişi tamamlanamadı. Yeniden dene.');
  }
}

export const passkeySupported = () => passkeys.isSupported();

/** Yüz tanıma, parmak izi ya da ekran kilidiyle giriş. Önce Profil'den kurulur. */
export async function signInWithPasskey(): Result {
  if (!passkeySupported()) throw new ApiError(400, 'Bu cihaz hızlı girişi desteklemiyor. Başka bir yolla devam et.');
  const question = await api.passkeyQuestion();
  // Sistem, "vazgeçti" ile "anahtar yok" durumunu güvenlik gereği ayırt ettirmez.
  const answer = await passkeys.get(question).catch(() => null);
  if (!answer) throw new ApiError(400, 'Hızlı giriş yapılmadı. Kurmadıysan başka bir yolla girip Profil’den kurabilirsin.');
  return (await api.passkeyAnswer(answer)).token;
}

export async function setUpPasskey(): Promise<boolean> {
  const question = await api.passkeySetupQuestion();
  const answer = await passkeys.create(question).catch((error: { name?: string }) => {
    if (error?.name === 'InvalidStateError') throw new ApiError(409, 'Hızlı giriş bu cihazda zaten kurulu.');
    return null;
  });
  if (!answer) return false;
  await api.savePasskey(answer);
  return true;
}
