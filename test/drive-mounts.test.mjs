// Google Drive 挂载纯函数单测（node --test）。
// 只测 drive-mounts.mjs 的纯函数，不碰网络、不碰 localStorage。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateCodeVerifier,
  generateCodeChallenge,
  generateState,
  buildAuthUrl,
  parseTokenResponse,
  normalizeDriveMount,
  normalizeDriveList,
  driveExportMime,
  driveMimeIcon,
  driveFileUrl,
  driveMediaUrl,
  resolveDriveShortcut,
  parseAbout,
  isNativeGoogleMime,
  isDriveFolder,
  DRIVE_SCOPE,
} from '../assets/drive-mounts.mjs';

test('PKCE：verifier 43 字符 base64url，challenge 为 SHA-256 的 base64url', async () => {
  const verifier = generateCodeVerifier();
  assert.equal(verifier.length, 43);
  assert.match(verifier, /^[A-Za-z0-9_-]+$/);
  const challenge = await generateCodeChallenge(verifier);
  assert.equal(challenge.length, 43);
  assert.match(challenge, /^[A-Za-z0-9_-]+$/);
  assert.notEqual(challenge, verifier);
  // 同一 verifier 两次算出同一 challenge。
  assert.equal(await generateCodeChallenge(verifier), challenge);
});

test('state：两次生成不同', () => {
  assert.notEqual(generateState(), generateState());
});

test('buildAuthUrl：含 offline + prompt=consent + S256 + scope', () => {
  const url = buildAuthUrl({
    clientId: 'abc.apps.googleusercontent.com',
    redirectUri: 'https://pan.nesive.com/',
    codeChallenge: 'CHALLENGE',
    state: 'STATE123',
  });
  const u = new URL(url);
  assert.equal(u.origin + u.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(u.searchParams.get('client_id'), 'abc.apps.googleusercontent.com');
  assert.equal(u.searchParams.get('redirect_uri'), 'https://pan.nesive.com/');
  assert.equal(u.searchParams.get('response_type'), 'code');
  assert.equal(u.searchParams.get('scope'), DRIVE_SCOPE);
  assert.equal(u.searchParams.get('access_type'), 'offline');
  assert.equal(u.searchParams.get('prompt'), 'consent');
  assert.equal(u.searchParams.get('code_challenge'), 'CHALLENGE');
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(u.searchParams.get('state'), 'STATE123');
});

test('parseTokenResponse：snake_case 转驼峰，expiresAt 提前 60 秒', () => {
  const now = Date.now();
  const parsed = parseTokenResponse({
    access_token: 'ya29.xxx',
    expires_in: 3600,
    refresh_token: '1//yyy',
    scope: DRIVE_SCOPE,
    token_type: 'Bearer',
  });
  assert.equal(parsed.accessToken, 'ya29.xxx');
  assert.equal(parsed.refreshToken, '1//yyy');
  assert.equal(parsed.scope, DRIVE_SCOPE);
  assert.ok(parsed.expiresAt > now + 3500000 && parsed.expiresAt <= now + 3600000);
  // refresh_token 缺失时为 undefined（不崩）。
  const parsed2 = parseTokenResponse({ access_token: 'ya29.zzz', expires_in: 3600 });
  assert.equal(parsed2.refreshToken, undefined);
});

test('normalizeDriveList：文件夹/原生文档/无 size 文件/快捷方式/翻页', () => {
  const json = {
    nextPageToken: 'TOKEN123',
    files: [
      { id: 'f1', name: '子文件夹', mimeType: 'application/vnd.google-apps.folder', modifiedTime: '2026-11-14T10:00:00.000Z' },
      { id: 'd1', name: '周报', mimeType: 'application/vnd.google-apps.document', modifiedTime: '2026-11-13T09:00:00.000Z', webViewLink: 'https://drive.google.com/file/d/d1/view' },
      { id: 's1', name: '预算表', mimeType: 'application/vnd.google-apps.spreadsheet', modifiedTime: '2026-11-12T09:00:00.000Z' },
      { id: 'p1', name: 'photo.png', mimeType: 'image/png', size: '2048', modifiedTime: '2026-11-11T09:00:00.000Z' },
      { id: 'a1', name: 'song.mp3', mimeType: 'audio/mpeg', size: '4096', modifiedTime: '2026-11-10T09:00:00.000Z' },
      { id: 'x1', name: '指向 photo 的快捷方式', mimeType: 'application/vnd.google-apps.shortcut', modifiedTime: '2026-11-09T09:00:00.000Z', shortcutDetails: { targetId: 'p1', targetMimeType: 'image/png' } },
      { id: 'x2', name: '坏掉的快捷方式', mimeType: 'application/vnd.google-apps.shortcut', modifiedTime: '2026-11-08T09:00:00.000Z', webViewLink: 'https://drive.google.com/file/d/x2/view' },
    ],
  };
  const { value, folders, nextPageToken } = normalizeDriveList(json, 'root');
  assert.equal(nextPageToken, 'TOKEN123');
  // 文件夹进 folders（{ id, name } 对象）。
  assert.deepEqual(folders, [{ id: 'f1', name: '子文件夹' }]);
  // 其余进 value；原生文档无 size。
  const doc = value.find((v) => v.key === 'd1');
  assert.equal(doc.name, '周报');
  assert.equal(doc.size, undefined);
  assert.equal(doc.httpMetadata.contentType, 'application/vnd.google-apps.document');
  assert.equal(doc.customMetadata.webViewLink, 'https://drive.google.com/file/d/d1/view');
  const png = value.find((v) => v.key === 'p1');
  assert.equal(png.size, 2048);
  assert.equal(png.uploaded, '2026-11-11T09:00:00.000Z');
  // 快捷方式解析目标类型（图片），key 仍是快捷方式自己的 id。
  const sc = value.find((v) => v.key === 'x1');
  assert.equal(sc.shortcutTargetId, 'p1');
  assert.equal(sc.httpMetadata.contentType, 'image/png');
  assert.equal(sc.isFolder, false);
  // 解析失败的快捷方式保留原 mimeType 与 webViewLink。
  const bad = value.find((v) => v.key === 'x2');
  assert.equal(bad.httpMetadata.contentType, 'application/vnd.google-apps.shortcut');
  assert.equal(bad.customMetadata.webViewLink, 'https://drive.google.com/file/d/x2/view');
});

test('normalizeDriveList：空响应不崩', () => {
  const { value, folders, nextPageToken } = normalizeDriveList({}, 'root');
  assert.deepEqual(value, []);
  assert.deepEqual(folders, []);
  assert.equal(nextPageToken, '');
});

test('driveExportMime：原生文档映射，不能导出的返回 null', () => {
  assert.equal(driveExportMime('application/vnd.google-apps.document'), 'application/pdf');
  assert.equal(driveExportMime('application/vnd.google-apps.spreadsheet'), 'application/pdf');
  assert.equal(driveExportMime('application/vnd.google-apps.presentation'), 'application/pdf');
  assert.equal(driveExportMime('application/vnd.google-apps.drawing'), 'image/png');
  assert.equal(driveExportMime('application/vnd.google-apps.form'), null);
  assert.equal(driveExportMime('application/vnd.google-apps.script'), null);
  assert.equal(driveExportMime('application/vnd.google-apps.folder'), null);
  assert.equal(driveExportMime('image/png'), null);
  assert.equal(driveExportMime('application/pdf'), null);
});

test('driveMimeIcon：原生类型映射，非原生返回 null（走扩展名兜底）', () => {
  assert.equal(driveMimeIcon('application/vnd.google-apps.folder'), '📁');
  assert.equal(driveMimeIcon('application/vnd.google-apps.document'), '📄');
  assert.equal(driveMimeIcon('application/vnd.google-apps.spreadsheet'), '📊');
  assert.equal(driveMimeIcon('application/vnd.google-apps.presentation'), '📽️');
  assert.equal(driveMimeIcon('application/vnd.google-apps.drawing'), '🎨');
  assert.equal(driveMimeIcon('application/vnd.google-apps.form'), '📝');
  assert.equal(driveMimeIcon('image/png'), null);
  assert.equal(driveMimeIcon(''), null);
});

test('driveFileUrl / driveMediaUrl：f 参数 + export 白名单参数', () => {
  assert.equal(driveFileUrl('abc123'), '/api/drive-proxy?f=abc123');
  assert.equal(
    driveFileUrl('abc123', 'application/pdf'),
    '/api/drive-proxy?f=abc123&export=application%2Fpdf'
  );
  const media = driveMediaUrl('abc123', 'ya29.xxx');
  assert.ok(media.startsWith('/api/drive-proxy?f=abc123&t='));
  assert.ok(!media.includes('refresh'));
  // 不带 token 时不拼 t 参数。
  assert.equal(driveMediaUrl('abc123', ''), '/api/drive-proxy?f=abc123');
});

test('resolveDriveShortcut：有 targetId 才解析', () => {
  assert.deepEqual(
    resolveDriveShortcut({ shortcutDetails: { targetId: 'p1', targetMimeType: 'image/png' } }),
    { id: 'p1', mimeType: 'image/png' }
  );
  assert.equal(resolveDriveShortcut({}), null);
  assert.equal(resolveDriveShortcut({ shortcutDetails: {} }), null);
});

test('parseAbout：只取 user 的三字段', () => {
  assert.deepEqual(
    parseAbout({ user: { displayName: 'Nesive', emailAddress: 'nesive@gmail.com', photoLink: 'https://x/y.jpg' } }),
    { accountName: 'Nesive', accountEmail: 'nesive@gmail.com', accountPhoto: 'https://x/y.jpg' }
  );
  assert.deepEqual(parseAbout({}), { accountName: '', accountEmail: '', accountPhoto: '' });
});

test('isNativeGoogleMime / isDriveFolder', () => {
  assert.equal(isNativeGoogleMime('application/vnd.google-apps.document'), true);
  assert.equal(isNativeGoogleMime('application/vnd.google-apps.folder'), true);
  assert.equal(isNativeGoogleMime('image/png'), false);
  assert.equal(isDriveFolder('application/vnd.google-apps.folder'), true);
  assert.equal(isDriveFolder('application/vnd.google-apps.document'), false);
});

test('normalizeDriveMount：默认值与字段清洗', () => {
  const m = normalizeDriveMount({ clientId: 'abc.apps.googleusercontent.com', refreshToken: '1//yyy' });
  assert.equal(m.type, 'drive');
  assert.equal(m.name, 'Google Drive');
  assert.equal(m.scope, DRIVE_SCOPE);
  assert.ok(m.id.startsWith('g-'));
  assert.equal(m.lastStatus, '');
});
