import type {
  Candidate, Crowd, EndedMatch, FarewellId, JoinResult, LikeItem, Likes, MatchSummary, Me, Message, ProfileInput, ReportReason, RoomDetail, RoomEntry, RoomMessage, RoomSummary, RoomTopic,
  DistrictId, PlusPackId, PoseId, Reveals, ServerEvent, SwipeKind, SwipeResult, VoiceGrant,
} from '@wimble/shared';
import type { VoiceIntro } from '@wimble/shared';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type * as Passkeys from 'react-native-passkeys';

/** Sunucusuz önizleme: istekler cihazdaki uydurma veriye gider. */
export const isDemo = process.env.EXPO_PUBLIC_DEMO === '1';

function guessBaseUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
  if (Platform.OS === 'web') return `http://${globalThis.location?.hostname ?? 'localhost'}:4000`;
  // Geliştirmede sunucu, uygulamayı sunan bilgisayarda çalışır.
  return `http://${Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost'}:4000`;
}
const baseUrl = guessBaseUrl();

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Bağlantı kurulamadı. İnternetini kontrol edip yeniden dene.';

let token: string | null = null;
let onSignedOut = () => {};
export const session = {
  setToken: (next: string | null) => { token = next; },
  onSignedOut: (handler: () => void) => { onSignedOut = handler; },
};

const demo = () => (require('@/demo/backend') as typeof import('@/demo/backend')).backend;

export const photoUri = (url: string) => (/^(data|blob|https?|file):/.test(url) ? url : `${baseUrl}${url}`);

async function request<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: object | FormData): Promise<T> {
  if (isDemo) return (await demo().handle(method, path, body)) as T;
  const isForm = body instanceof FormData;
  const response = await fetch(baseUrl + path, {
    method,
    headers: { ...(token && { authorization: `Bearer ${token}` }), ...(body && !isForm && { 'content-type': 'application/json' }) },
    body: body && (isForm ? body : JSON.stringify(body)),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && token) onSignedOut();
    throw new ApiError(response.status, data?.error ?? 'Bir şey ters gitti. Birazdan yeniden dene.');
  }
  return data as T;
}

export type NewRoom = { title: string; topic: RoomTopic; district: DistrictId; entry: RoomEntry; capacity: number; crowd: Crowd };
export type PickedPhoto = { uri: string; mimeType?: string; file?: File };

/** Alanlar dosyadan önce eklenir; sunucu yalnızca dosyadan önce gelenleri okur. */
function photoForm(photo: PickedPhoto, fields: Record<string, string> = {}) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  if (photo.file) form.append('file', photo.file);
  else form.append('file', { uri: photo.uri, name: 'photo.jpg', type: photo.mimeType ?? 'image/jpeg' } as unknown as Blob);
  return form;
}

async function introForm(url: string) {
  const form = new FormData();
  if (Platform.OS === 'web') form.append('file', await (await fetch(url)).blob(), 'ses');
  else form.append('file', { uri: url, name: 'ses.m4a', type: 'audio/mp4' } as unknown as Blob);
  return form;
}

export const api = {
  requestCode: (phone: string) => request<{ sent: true; devCode?: string }>('POST', '/auth/code', { phone }),
  verifyCode: (phone: string, code: string) => request<{ token: string }>('POST', '/auth/verify', { phone, code }),
  signInWith: (provider: 'apple' | 'google', idToken: string) => request<{ token: string }>('POST', `/auth/${provider}`, { idToken }),
  passkeyQuestion: () => request<Parameters<typeof Passkeys.get>[0]>('POST', '/auth/passkey/options', {}),
  passkeyAnswer: (answer: object) => request<{ token: string }>('POST', '/auth/passkey', answer),
  passkeySetupQuestion: () => request<Parameters<typeof Passkeys.create>[0]>('POST', '/me/passkeys/options', {}),
  savePasskey: (answer: object) => request('POST', '/me/passkeys', answer),
  logout: () => request('POST', '/auth/logout'),

  me: () => request<Me>('GET', '/me'),
  saveProfile: (input: ProfileInput) => request<Me>('PUT', '/me', input),
  deleteAccount: () => request('DELETE', '/me'),
  addPhoto: (photo: PickedPhoto) => request<Me>('POST', '/me/photos', photoForm(photo)),
  sendSelfie: (photo: PickedPhoto, pose: PoseId) => request<Me>('POST', '/me/selfie', photoForm(photo, { pose })),
  buyPlus: (pack: PlusPackId) => request<Me>('POST', '/me/plus', { pack }),
  appeal: (body: string) => request('POST', '/me/appeal', { body }),
  claimPhoto: (photo: PickedPhoto, contact: string, detail: string) => request('POST', '/photo-claims', photoForm(photo, { contact, detail })),
  /** Yalnızca önizlemede: zamanı ileri alır, hesabı kapatır, ücretsiz pakete döner. */
  demo: (what: 'saat' | 'kapat' | 'normal') => request('POST', `/demo/${what}`),
  /** Önizlemede sunucu yok, kayıt adresi olduğu gibi profile yazılır. */
  saveIntro: async (recording: VoiceIntro) => request<Me>('POST', '/me/intro', isDemo ? recording : await introForm(recording.url)),
  removeIntro: () => request<Me>('DELETE', '/me/intro'),
  removePhoto: (id: string) => request<Me>('DELETE', `/me/photos/${id}`),
  makeFirstPhoto: (id: string) => request<Me>('POST', `/me/photos/${id}/first`),

  discover: () => request<Candidate[]>('GET', '/discover'),
  person: (id: string) => request<Candidate>('GET', `/people/${id}`),
  swipe: (userId: string, kind: SwipeKind) => request<SwipeResult>('POST', '/swipes', { userId, kind }),
  undoSwipe: () => request<{ person: Candidate | null; superLikesLeft: number }>('POST', '/swipes/undo'),

  likes: () => request<Likes>('GET', '/likes'),
  reveal: (id: string) => request<{ item: LikeItem; reveals: Reveals }>('POST', `/likes/${id}/reveal`),

  matches: () => request<MatchSummary[]>('GET', '/matches'),
  unmatch: (id: string) => request('DELETE', `/matches/${id}`),
  endedMatches: () => request<EndedMatch[]>('GET', '/matches/ended'),
  farewell: (id: string, text: FarewellId) => request('POST', `/matches/${id}/farewell`, { id: text }),
  pairTable: (id: string) => request<{ id: string }>('POST', `/matches/${id}/table`),
  messages: (id: string, before?: number) => request<Message[]>('GET', `/matches/${id}/messages${before ? `?before=${before}` : ''}`),
  sendMessage: (id: string, body: string) => request<Message>('POST', `/matches/${id}/messages`, { body }),
  markRead: (id: string) => request('POST', `/matches/${id}/read`),

  rooms: () => request<RoomSummary[]>('GET', '/rooms'),
  createRoom: (room: NewRoom) => request<{ id: string }>('POST', '/rooms', room),
  room: (id: string) => request<RoomDetail>('GET', `/rooms/${id}`),
  joinRoom: (id: string) => request<JoinResult>('POST', `/rooms/${id}/join`),
  leaveRoom: (id: string) => request('POST', `/rooms/${id}/leave`),
  continueTalk: (id: string) => request('POST', `/rooms/${id}/continue`),
  closeRoom: (id: string) => request('DELETE', `/rooms/${id}`),
  voice: (id: string) => request<VoiceGrant>('POST', `/rooms/${id}/voice`),
  sendRoomMessage: (id: string, body: string) => request<RoomMessage>('POST', `/rooms/${id}/messages`, { body }),
  likeInRoom: (id: string, userId: string) => request<SwipeResult>('POST', `/rooms/${id}/members/${userId}/like`),
  answerRequest: (id: string, userId: string, accept: boolean) => request('POST', `/rooms/${id}/requests/${userId}`, { accept }),
  muteMember: (id: string, userId: string, muted: boolean) => request('POST', `/rooms/${id}/members/${userId}/mute`, { muted }),
  removeMember: (id: string, userId: string) => request('DELETE', `/rooms/${id}/members/${userId}`),

  block: (userId: string) => request('POST', '/blocks', { userId }),
  report: (userId: string, reason: ReportReason, roomId?: string) => request('POST', '/reports', { userId, reason, roomId }),
};

type Handlers = { event: (event: ServerEvent) => void; status: (online: boolean) => void };

/** Canlı bağlantı. Koparsa artan aralıklarla yeniden kurar; dönen işlev kapatır. */
export function openLive(sessionToken: string, on: Handlers): () => void {
  if (isDemo) return demo().subscribe(on);
  let socket: WebSocket;
  let closed = false;
  let retry = 0;
  let timer: ReturnType<typeof setTimeout>;
  const connect = () => {
    socket = new WebSocket(`${baseUrl.replace(/^http/, 'ws')}/live`);
    socket.onopen = () => socket.send(sessionToken);
    socket.onmessage = ({ data }) => {
      const event = JSON.parse(data) as ServerEvent;
      if (event.type === 'ready') {
        retry = 0;
        on.status(true);
      }
      on.event(event);
    };
    socket.onclose = ({ code }) => {
      if (closed) return;
      on.status(false);
      if (code === 4001) return onSignedOut();
      timer = setTimeout(connect, Math.min(15_000, 500 * 2 ** retry++));
    };
  };
  connect();
  return () => {
    closed = true;
    clearTimeout(timer);
    socket.close();
  };
}
