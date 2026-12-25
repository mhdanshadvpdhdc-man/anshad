import type { LocalBackupBundle } from '../types/app';

export interface TeraBoxStatus {
  configured: boolean;
  connected: boolean;
  callbackUrl: string;
}

export interface TeraBoxBackupFile {
  path: string;
  name: string;
  sizeBytes: number;
  modifiedTime: string;
}

export function isTrustedOAuthOrigin(origin: string): boolean {
  return origin === window.location.origin;
}

export async function getTeraBoxStatus(): Promise<TeraBoxStatus> {
  const res = await fetch('/api/terabox/status', { credentials: 'include' });
  if (!res.ok) {
    throw new Error('Unable to check TeraBox status.');
  }
  return (await res.json()) as TeraBoxStatus;
}

export async function getTeraBoxAuthUrl(): Promise<string> {
  const res = await fetch('/api/terabox/auth/url', { credentials: 'include' });
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || 'TeraBox authorization URL is unavailable.');
  }
  return data.url;
}

export async function listTeraBoxBackupsClient(): Promise<TeraBoxBackupFile[]> {
  const res = await fetch('/api/terabox/backups', { credentials: 'include' });
  const data = (await res.json().catch(() => ({}))) as { backups?: TeraBoxBackupFile[]; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to load TeraBox backups.');
  }
  return data.backups || [];
}

export async function uploadTeraBoxBackupClient(bundle: LocalBackupBundle): Promise<TeraBoxBackupFile> {
  const res = await fetch('/api/terabox/backups', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bundle }),
  });
  const data = (await res.json().catch(() => ({}))) as { backup?: TeraBoxBackupFile; error?: string };
  if (!res.ok || !data.backup) {
    throw new Error(data.error || 'Unable to upload backup to TeraBox.');
  }
  return data.backup;
}

export async function deleteTeraBoxBackupClient(path: string): Promise<void> {
  const res = await fetch('/api/terabox/backups', {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to delete TeraBox backup.');
  }
}

export async function disconnectTeraBox(): Promise<void> {
  await fetch('/api/terabox/logout', {
    method: 'POST',
    credentials: 'include',
  });
}
