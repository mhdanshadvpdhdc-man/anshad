import crypto from 'node:crypto';
import type { TeraBoxSessionEntry } from './oauthHelpers';

const TERABOX_AUTHORIZE_URL = 'https://www.terabox.com/outside/authorize';
const TERABOX_DEFAULT_API_HOST = 'https://www.terabox.com';
const TERABOX_BACKUP_DIR = '/Hikmah AI Backups';
const SHARD_SIZE_BYTES = 4 * 1024 * 1024; // 4 MiB standard chunk size

export interface TeraBoxConfig {
  clientId: string;
  clientSecret: string;
  privateSecret: string;
}

export function getTeraBoxConfig(): TeraBoxConfig | null {
  const clientId = (process.env['TERABOX_CLIENT_ID'] || '').trim();
  const clientSecret = (process.env['TERABOX_CLIENT_SECRET'] || '').trim();
  const privateSecret = (process.env['TERABOX_PRIVATE_SECRET'] || '').trim();
  if (!clientId || !clientSecret || !privateSecret) return null;
  return { clientId, clientSecret, privateSecret };
}

function md5Hex(value: string | Buffer): string {
  return crypto.createHash('md5').update(value).digest('hex');
}

function signRequest(cfg: TeraBoxConfig, timestampSec: number): string {
  return md5Hex(`${cfg.clientId}_${timestampSec}_${cfg.clientSecret}_${cfg.privateSecret}`);
}

export function buildTeraBoxAuthorizeUrl(
  cfg: TeraBoxConfig,
  redirectUri: string,
  state: string,
): string {
  const params = new URLSearchParams({
    clientId: cfg.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    state,
  });
  return `${TERABOX_AUTHORIZE_URL}?${params.toString()}`;
}

export async function exchangeTeraBoxCode(
  cfg: TeraBoxConfig,
  code: string,
  redirectUri: string,
): Promise<Omit<TeraBoxSessionEntry, 'expiresAt'>> {
  const timestamp = Math.floor(Date.now() / 1000);
  const sign = signRequest(cfg, timestamp);

  const tokenParams = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    redirect_uri: redirectUri,
    timestamp: String(timestamp),
    sign,
  });

  const tokenRes = await fetch(`${TERABOX_DEFAULT_API_HOST}/oauth/gettoken`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: tokenParams,
  });

  if (!tokenRes.ok) {
    throw new Error(`TeraBox token exchange failed (HTTP ${tokenRes.status}).`);
  }

  const tokenJson = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    error_description?: string;
    errmsg?: string;
    errno?: number;
  };

  if (!tokenJson.access_token) {
    throw new Error(
      tokenJson.error_description || tokenJson.errmsg || 'TeraBox did not return an access token.',
    );
  }

  // Fetch user-specific dynamic api_domain and upload_domain via /oauth/tokeninfo
  let apiDomain = TERABOX_DEFAULT_API_HOST;
  let uploadDomain = TERABOX_DEFAULT_API_HOST;

  try {
    const infoUrl = new URL(`${TERABOX_DEFAULT_API_HOST}/oauth/tokeninfo`);
    infoUrl.searchParams.set('access_token', tokenJson.access_token);
    const infoRes = await fetch(infoUrl.toString(), { headers: { Accept: 'application/json' } });
    if (infoRes.ok) {
      const infoJson = (await infoRes.json()) as {
        api_domain?: string;
        upload_domain?: string;
      };
      if (infoJson.api_domain && /^https?:\/\//i.test(infoJson.api_domain)) {
        apiDomain = infoJson.api_domain.replace(/\/+$/, '');
      }
      if (infoJson.upload_domain && /^https?:\/\//i.test(infoJson.upload_domain)) {
        uploadDomain = infoJson.upload_domain.replace(/\/+$/, '');
      }
    }
  } catch {
    // Keep default host if tokeninfo endpoint omits dynamic routing fields
  }

  return {
    accessToken: tokenJson.access_token,
    ...(tokenJson.refresh_token ? { refreshToken: tokenJson.refresh_token } : {}),
    apiDomain,
    uploadDomain,
  };
}

export interface TeraBoxBackupItem {
  path: string;
  name: string;
  sizeBytes: number;
  modifiedTime: string;
}

export async function listTeraBoxBackups(
  session: TeraBoxSessionEntry,
): Promise<TeraBoxBackupItem[]> {
  const url = new URL(`${session.apiDomain}/rest/2.0/xpan/file`);
  url.searchParams.set('method', 'list');
  url.searchParams.set('dir', TERABOX_BACKUP_DIR);
  url.searchParams.set('order', 'time');
  url.searchParams.set('desc', '1');
  url.searchParams.set('access_token', session.accessToken);

  const res = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`Could not list TeraBox backups (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as {
    errno?: number;
    errmsg?: string;
    list?: Array<{
      path?: string;
      server_filename?: string;
      size?: number;
      server_mtime?: number;
      isdir?: number;
    }>;
  };

  // errno -9 indicates the folder hasn't been created yet
  if (data.errno === -9 || data.errno === 2) {
    return [];
  }
  if (data.errno && data.errno !== 0) {
    throw new Error(data.errmsg || `TeraBox list error (${data.errno}).`);
  }

  return (data.list || [])
    .filter((f) => f.isdir !== 1 && typeof f.path === 'string' && f.server_filename?.endsWith('.json'))
    .map((f) => ({
      path: String(f.path),
      name: String(f.server_filename || 'backup.json'),
      sizeBytes: Number(f.size || 0),
      modifiedTime: new Date(Number(f.server_mtime || Date.now() / 1000) * 1000).toISOString(),
    }));
}

export async function uploadTeraBoxBackup(
  session: TeraBoxSessionEntry,
  bundleJson: string,
): Promise<TeraBoxBackupItem> {
  const buffer = Buffer.from(bundleJson, 'utf8');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const fileName = `hikmah-ai-backup-${stamp}.json`;
  const remotePath = `${TERABOX_BACKUP_DIR}/${fileName}`;

  // Split into shards and compute per-shard MD5 list
  const chunks: Buffer[] = [];
  const blockList: string[] = [];
  for (let offset = 0; offset < buffer.length; offset += SHARD_SIZE_BYTES) {
    const chunk = buffer.subarray(offset, offset + SHARD_SIZE_BYTES);
    chunks.push(chunk);
    blockList.push(md5Hex(chunk));
  }
  if (chunks.length === 0) {
    chunks.push(Buffer.from('{}', 'utf8'));
    blockList.push(md5Hex(chunks[0]));
  }

  // Step 1: Pre-create
  const precreateUrl = new URL(`${session.apiDomain}/rest/2.0/xpan/file`);
  precreateUrl.searchParams.set('method', 'precreate');
  precreateUrl.searchParams.set('access_token', session.accessToken);

  const preBody = new URLSearchParams({
    path: remotePath,
    size: String(buffer.length),
    isdir: '0',
    autoinit: '1',
    rtype: '3',
    block_list: JSON.stringify(blockList),
  });

  const preRes = await fetch(precreateUrl.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: preBody,
  });
  const preData = (await preRes.json()) as { errno?: number; errmsg?: string; uploadid?: string };
  if (!preRes.ok || (preData.errno && preData.errno !== 0) || !preData.uploadid) {
    throw new Error(preData.errmsg || `TeraBox pre-upload failed (${preData.errno ?? preRes.status}).`);
  }

  // Step 2: Upload each shard to dynamic upload_domain
  for (let i = 0; i < chunks.length; i += 1) {
    const uploadUrl = new URL(`${session.uploadDomain}/rest/2.0/pcs/superfile2`);
    uploadUrl.searchParams.set('method', 'upload');
    uploadUrl.searchParams.set('access_token', session.accessToken);
    uploadUrl.searchParams.set('type', 'tmpfile');
    uploadUrl.searchParams.set('path', remotePath);
    uploadUrl.searchParams.set('uploadid', preData.uploadid);
    uploadUrl.searchParams.set('partseq', String(i));

    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(chunks[i])], { type: 'application/json' }), fileName);

    const shardRes = await fetch(uploadUrl.toString(), { method: 'POST', body: form });
    if (!shardRes.ok) {
      throw new Error(`TeraBox shard upload failed (HTTP ${shardRes.status}).`);
    }
  }

  // Step 3: Create / merge file
  const createUrl = new URL(`${session.apiDomain}/rest/2.0/xpan/file`);
  createUrl.searchParams.set('method', 'create');
  createUrl.searchParams.set('access_token', session.accessToken);

  const createBody = new URLSearchParams({
    path: remotePath,
    size: String(buffer.length),
    isdir: '0',
    rtype: '3',
    uploadid: preData.uploadid,
    block_list: JSON.stringify(blockList),
  });

  const createRes = await fetch(createUrl.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: createBody,
  });
  const createData = (await createRes.json()) as {
    errno?: number;
    errmsg?: string;
    path?: string;
    size?: number;
  };
  if (!createRes.ok || (createData.errno && createData.errno !== 0)) {
    throw new Error(createData.errmsg || `TeraBox finalize failed (${createData.errno ?? createRes.status}).`);
  }

  return {
    path: createData.path || remotePath,
    name: fileName,
    sizeBytes: Number(createData.size ?? buffer.length),
    modifiedTime: new Date().toISOString(),
  };
}

export async function deleteTeraBoxBackup(
  session: TeraBoxSessionEntry,
  remotePath: string,
): Promise<void> {
  if (!remotePath.startsWith(`${TERABOX_BACKUP_DIR}/`)) {
    throw new Error('Only Hikmah AI backup files can be deleted from this workspace.');
  }

  const url = new URL(`${session.apiDomain}/rest/2.0/xpan/file`);
  url.searchParams.set('method', 'filemanager');
  url.searchParams.set('opera', 'delete');
  url.searchParams.set('access_token', session.accessToken);

  const res = await fetch(url.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      async: '0',
      filelist: JSON.stringify([remotePath]),
    }),
  });
  const data = (await res.json()) as { errno?: number; errmsg?: string };
  if (!res.ok || (data.errno && data.errno !== 0)) {
    throw new Error(data.errmsg || `TeraBox delete failed (${data.errno ?? res.status}).`);
  }
}
