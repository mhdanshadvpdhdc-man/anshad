import type { LocalBackupBundle } from '../types/app';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const BACKUP_FOLDER_NAME = 'Hikmah AI Backups';

export interface DriveBackupFile {
  id: string;
  name: string;
  modifiedTime: string;
  sizeBytes: number;
  conversationsCount?: number;
  revisionsCount?: number;
}

export class DriveAuthError extends Error {
  constructor(message = 'Your Google Drive session expired. Please reconnect Google Drive to continue.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

async function handleDriveResponse(res: Response, fallbackMessage: string): Promise<void> {
  if (res.ok) return;
  if (res.status === 401 || res.status === 403) {
    throw new DriveAuthError();
  }
  let detail = fallbackMessage;
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    if (body?.error?.message) detail = body.error.message;
  } catch {
    // Keep fallback message
  }
  throw new Error(detail);
}

async function findOrCreateBackupFolder(accessToken: string): Promise<string> {
  const q = encodeURIComponent(
    `name = '${BACKUP_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false and appProperties has { key='hikmahFolder' and value='true' }`,
  );
  const searchRes = await fetch(`${DRIVE_FILES_API}?q=${q}&fields=files(id,name)&pageSize=5`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await handleDriveResponse(searchRes, 'Could not search Google Drive folders.');
  const searchData = (await searchRes.json()) as { files?: Array<{ id: string }> };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  const createRes = await fetch(DRIVE_FILES_API, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: BACKUP_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
      appProperties: { hikmahFolder: 'true' },
    }),
  });
  await handleDriveResponse(createRes, 'Could not create backup folder in Google Drive.');
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

function mapDriveFile(raw: {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
  appProperties?: Record<string, string>;
}): DriveBackupFile {
  const convCount = raw.appProperties?.conversationsCount
    ? Number(raw.appProperties.conversationsCount)
    : undefined;
  const revCount = raw.appProperties?.revisionsCount
    ? Number(raw.appProperties.revisionsCount)
    : undefined;

  return {
    id: raw.id,
    name: raw.name,
    modifiedTime: raw.modifiedTime || new Date().toISOString(),
    sizeBytes: Number(raw.size || 0),
    ...(Number.isFinite(convCount) ? { conversationsCount: convCount } : {}),
    ...(Number.isFinite(revCount) ? { revisionsCount: revCount } : {}),
  };
}

export async function listDriveBackups(accessToken: string): Promise<DriveBackupFile[]> {
  const q = encodeURIComponent(`appProperties has { key='hikmahBackup' and value='true' } and trashed = false`);
  const fields = encodeURIComponent('files(id,name,modifiedTime,size,appProperties)');
  const res = await fetch(
    `${DRIVE_FILES_API}?q=${q}&fields=${fields}&orderBy=modifiedTime%20desc&pageSize=30`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  await handleDriveResponse(res, 'Could not load backups from Google Drive.');
  const data = (await res.json()) as {
    files?: Array<{
      id: string;
      name: string;
      modifiedTime?: string;
      size?: string;
      appProperties?: Record<string, string>;
    }>;
  };
  return (data.files || []).map(mapDriveFile);
}

export async function uploadDriveBackup(
  accessToken: string,
  bundle: LocalBackupBundle,
): Promise<DriveBackupFile> {
  const folderId = await findOrCreateBackupFolder(accessToken);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const fileName = `hikmah-ai-backup-${stamp}.json`;

  const metadata = {
    name: fileName,
    mimeType: 'application/json',
    parents: [folderId],
    appProperties: {
      hikmahBackup: 'true',
      conversationsCount: String(bundle.conversations.length),
      revisionsCount: String(bundle.revisions.length),
    },
  };

  const jsonContent = JSON.stringify(bundle);
  const boundary = `hikmah_boundary_${Date.now().toString(36)}`;
  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    jsonContent,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch(
    `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,modifiedTime,size,appProperties`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    },
  );
  await handleDriveResponse(res, 'Could not upload backup to Google Drive.');
  const created = (await res.json()) as {
    id: string;
    name: string;
    modifiedTime?: string;
    size?: string;
    appProperties?: Record<string, string>;
  };
  return mapDriveFile(created);
}

export async function downloadDriveBackup(accessToken: string, fileId: string): Promise<unknown> {
  const res = await fetch(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await handleDriveResponse(res, 'Could not download backup from Google Drive.');
  return res.json();
}

export async function deleteDriveBackup(accessToken: string, fileId: string): Promise<void> {
  const res = await fetch(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await handleDriveResponse(res, 'Could not delete backup from Google Drive.');
}
