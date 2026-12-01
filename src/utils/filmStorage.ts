import type { PinnedFilmRecord } from '../types';
import { safeFetchJson } from './apiClient';

const DB_NAME = 'adversity_studio_db';
const DB_VERSION = 1;
const STORE_NAME = 'films';
const PINNED_KEY = 'pinned_film';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function savePinnedFilmLocal(record: PinnedFilmRecord): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record, PINNED_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to save pinned film locally'));
    });
    db.close();
  } catch (err) {
    console.warn('Could not save pinned film to IndexedDB:', err);
  }
}

export async function loadPinnedFilmLocal(): Promise<PinnedFilmRecord | null> {
  try {
    const db = await openDb();
    const result = await new Promise<PinnedFilmRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(PINNED_KEY);
      req.onsuccess = () => resolve((req.result as PinnedFilmRecord) || null);
      req.onerror = () => reject(req.error || new Error('Failed to load pinned film locally'));
    });
    db.close();
    return result;
  } catch (err) {
    console.warn('Could not read pinned film from IndexedDB:', err);
    return null;
  }
}

export async function clearPinnedFilmLocal(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(PINNED_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to clear pinned film locally'));
    });
    db.close();
  } catch (err) {
    console.warn('Could not clear pinned film from IndexedDB:', err);
  }
}

export async function savePinnedFilmRemote(record: PinnedFilmRecord): Promise<void> {
  const { compiledBlob, clips, ...metaPayload } = record;
  const canUploadVideoRemotely = Boolean(
    compiledBlob && compiledBlob.size <= 4 * 1024 * 1024,
  );
  await safeFetchJson(
    '/api/film/pinned',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...metaPayload,
        clips: [],
        hasServerVideo: Boolean(canUploadVideoRemotely || record.hasServerVideo),
      }),
    },
    'Failed to save pinned film on server.',
  );

  for (const clip of clips) {
    await safeFetchJson(
      `/api/film/pinned/clip/${encodeURIComponent(clip.beatId)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(clip),
      },
      `Failed to save audio clip for ${clip.beatId}.`,
    );
  }

  if (compiledBlob && canUploadVideoRemotely) {
    const vidResp = await fetch('/api/film/pinned/video', {
      method: 'POST',
      headers: {
        'Content-Type': record.compiledMimeType || compiledBlob.type || 'video/webm',
      },
      body: compiledBlob,
    });
    if (!vidResp.ok) {
      console.warn('Pinned film metadata saved, but server video upload failed.');
    }
  }
}

export async function loadPinnedFilmRemote(): Promise<PinnedFilmRecord | null> {
  try {
    const data = await safeFetchJson<{ pinned: PinnedFilmRecord | null }>(
      '/api/film/pinned',
      undefined,
      'Could not load pinned film.',
    );
    if (!data?.pinned) return null;

    const record = data.pinned;
    if (record.hasServerVideo) {
      try {
        const vidResp = await fetch('/api/film/pinned/video');
        const contentType = (vidResp.headers.get('content-type') || '').toLowerCase();
        if (vidResp.ok && !contentType.includes('text/html')) {
          record.compiledBlob = await vidResp.blob();
        }
      } catch (err) {
        console.warn('Could not fetch pinned video blob from server:', err);
      }
    }
    return record;
  } catch {
    return null;
  }
}

export async function clearPinnedFilmRemote(): Promise<void> {
  try {
    await fetch('/api/film/pinned', { method: 'DELETE' });
  } catch (err) {
    console.warn('Could not clear pinned film on server:', err);
  }
}
