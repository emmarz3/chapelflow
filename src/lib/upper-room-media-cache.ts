import type { UpperRoomPost } from "../services/chapelflow";

const DATABASE_NAME = "chapelflow-upper-room-media";
const DATABASE_VERSION = 1;
const STORE_NAME = "recent-posts";
const MAX_RECENT_POSTS = 12;
const MAX_CACHED_BYTES = 150 * 1024 * 1024;
const MAX_POST_BYTES = 50 * 1024 * 1024;
const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
let cacheEpoch = 0;
const activeDownloads = new Set<AbortController>();

export interface CachedUpperRoomPost {
  key: string;
  userId: string;
  post: UpperRoomPost;
  media: Array<{ id: string; blob: Blob; bytes: number; contentType: string }>;
  savedAt: number;
  bytes: number;
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("Offline media storage is not available in this browser."));
  }
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: "key" });
        store.createIndex("userId", "userId", { unique: false });
        store.createIndex("savedAt", "savedAt", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open offline media storage."));
    request.onblocked = () => reject(new Error("Offline media storage is busy in another tab."));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("Offline media storage failed."));
    transaction.onabort = () => reject(transaction.error || new Error("Offline media storage was interrupted."));
  });
}

function readUserRecords(store: IDBObjectStore, userId: string): Promise<CachedUpperRoomPost[]> {
  return new Promise((resolve, reject) => {
    const request = store.index("userId").getAll(userId);
    request.onsuccess = () => resolve((request.result || []) as CachedUpperRoomPost[]);
    request.onerror = () => reject(request.error || new Error("Could not read recent media."));
  });
}

async function fetchMediaBlob(url: string, signal: AbortSignal): Promise<Blob | null> {
  try {
    const resolved = new URL(url, window.location.href);
    if (resolved.protocol !== "https:" && resolved.origin !== window.location.origin) return null;
    const response = await fetch(resolved.href, {
      method: "GET",
      credentials: "same-origin",
      mode: "cors",
      cache: "no-store",
      signal,
    });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.size || blob.size > MAX_MEDIA_BYTES) return null;
    if (!blob.type.startsWith("image/") && !blob.type.startsWith("video/")) return null;
    return blob;
  } catch {
    return null;
  }
}

export async function saveRecentUpperRoomPost(
  userId: string,
  post: UpperRoomPost,
): Promise<{ cachedCount: number; mediaCount: number; bytes: number }> {
  if (!userId || !post.media.length || post.isStory) {
    return { cachedCount: 0, mediaCount: post.media.length, bytes: 0 };
  }

  const saveEpoch = cacheEpoch;
  const controller = new AbortController();
  activeDownloads.add(controller);
  let database: IDBDatabase | null = null;

  try {
    database = await openDatabase();
    const existingTransaction = database.transaction(STORE_NAME, "readonly");
    const existingDone = transactionDone(existingTransaction);
    const existingRequest = existingTransaction.objectStore(STORE_NAME).get(userId + ":" + post.id);
    const existing = await new Promise<CachedUpperRoomPost | undefined>((resolve, reject) => {
      existingRequest.onsuccess = () => resolve(existingRequest.result as CachedUpperRoomPost | undefined);
      existingRequest.onerror = () =>
        reject(existingRequest.error || new Error("Could not inspect the offline copy."));
    });
    await existingDone;

    if (saveEpoch !== cacheEpoch || controller.signal.aborted) {
      return { cachedCount: 0, mediaCount: post.media.length, bytes: 0 };
    }

    const stillFresh =
      existing &&
      Date.now() - existing.savedAt < 60 * 60 * 1000 &&
      post.media.every((item) => existing.media.some((cached) => cached.id === item.id));
    if (stillFresh) {
      return {
        cachedCount: existing.media.length,
        mediaCount: post.media.length,
        bytes: existing.bytes,
      };
    }

    const downloaded: Array<{ id: string; blob: Blob; bytes: number; contentType: string }> = [];
    let downloadedBytes = 0;
    let nextMediaIndex = 0;

    // Two concurrent downloads speed up multi-image posts while limiting the
    // bandwidth and memory burst on mobile devices.
    const downloadWorker = async () => {
      while (!controller.signal.aborted && saveEpoch === cacheEpoch) {
        const index = nextMediaIndex++;
        if (index >= post.media.length) return;
        const item = post.media[index];
        if (!item) continue;
        const blob = await fetchMediaBlob(item.url, controller.signal);
        if (
          !blob ||
          controller.signal.aborted ||
          saveEpoch !== cacheEpoch ||
          downloadedBytes + blob.size > MAX_POST_BYTES
        ) {
          continue;
        }
        downloaded.push({
          id: item.id,
          blob,
          bytes: blob.size,
          contentType: blob.type,
        });
        downloadedBytes += blob.size;
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(2, post.media.length) }, () => downloadWorker()),
    );

    if (controller.signal.aborted || saveEpoch !== cacheEpoch) {
      return { cachedCount: 0, mediaCount: post.media.length, bytes: 0 };
    }

    const mediaById = new Map<
      string,
      { id: string; blob: Blob; bytes: number; contentType: string }
    >();
    for (const item of existing?.media || []) {
      if (post.media.some((source) => source.id === item.id)) {
        mediaById.set(item.id, item);
      }
    }
    for (const item of downloaded) mediaById.set(item.id, item);

    const media: Array<{ id: string; blob: Blob; bytes: number; contentType: string }> = [];
    let bytes = 0;
    for (const item of mediaById.values()) {
      if (bytes + item.bytes > MAX_POST_BYTES) continue;
      media.push(item);
      bytes += item.bytes;
    }

    if (controller.signal.aborted || saveEpoch !== cacheEpoch) {
      return { cachedCount: 0, mediaCount: post.media.length, bytes: 0 };
    }

    const record: CachedUpperRoomPost = {
      key: userId + ":" + post.id,
      userId,
      post,
      media,
      savedAt: Date.now(),
      bytes,
    };

    const transaction = database.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    store.put(record);

    const allRequest = store.index("userId").getAll(userId);
    allRequest.onsuccess = () => {
      const records = (allRequest.result as CachedUpperRoomPost[]).sort(
        (left, right) => right.savedAt - left.savedAt,
      );
      let retainedPosts = 0;
      let retainedBytes = 0;
      for (const item of records) {
        const keep =
          retainedPosts < MAX_RECENT_POSTS &&
          (retainedPosts === 0 || retainedBytes + item.bytes <= MAX_CACHED_BYTES);
        if (keep) {
          retainedPosts += 1;
          retainedBytes += item.bytes;
        } else {
          store.delete(item.key);
        }
      }
    };
    await transactionDone(transaction);
    return { cachedCount: media.length, mediaCount: post.media.length, bytes };
  } finally {
    activeDownloads.delete(controller);
    database?.close();
  }
}

export async function getRecentUpperRoomPosts(userId: string): Promise<CachedUpperRoomPost[]> {
  if (!userId) return [];
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const done = transactionDone(transaction);
    const records = await readUserRecords(transaction.objectStore(STORE_NAME), userId);
    await done;
    return records.sort((left, right) => right.savedAt - left.savedAt).slice(0, MAX_RECENT_POSTS);
  } finally {
    database.close();
  }
}

export async function clearRecentUpperRoomMedia(): Promise<void> {
  cacheEpoch += 1;
  for (const controller of activeDownloads) controller.abort();
  activeDownloads.clear();
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith("chapelflow:recent-media:")) window.localStorage.removeItem(key);
    }
  } catch {
    // Private browsing modes may disable local storage.
  }
  if (typeof indexedDB === "undefined") return;
  let database: IDBDatabase | null = null;
  try {
    database = await openDatabase();
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).clear();
    await transactionDone(transaction);
  } catch {
    // Sign-out must continue even if browser storage has already been disabled or cleared.
  } finally {
    database?.close();
  }
}
