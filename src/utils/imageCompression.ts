export interface PendingPhotosPayload {
  profilePhoto: string | null;
  galleryPhotos: (string | null)[];
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Não foi possível ler a imagem selecionada.'));
      }
    };
    reader.onerror = () => reject(new Error('Erro ao ler o ficheiro de imagem.'));
    reader.readAsDataURL(file);
  });
}

export async function readAndCompressImageFile(
  file: File,
  maxDim = 1080,
  quality = 0.82
): Promise<string> {
  const fallbackDataUrl = await readFileAsDataUrl(file);

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (!width || !height) {
          resolve(fallbackDataUrl);
          return;
        }

        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(fallbackDataUrl);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed && compressed.startsWith('data:image/') ? compressed : fallbackDataUrl);
      } catch {
        resolve(fallbackDataUrl);
      }
    };
    img.onerror = () => resolve(fallbackDataUrl);
    img.src = fallbackDataUrl;
  });
}

const IDB_NAME = 'kupido_pending_media';
const IDB_STORE = 'pending_photos';

function openPendingDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Erro ao abrir IndexedDB'));
  });
}

function getStorageKey(email: string): string {
  return `kupido_pending_photos_${email.trim().toLowerCase()}`;
}

export async function savePendingRegistrationPhotos(
  email: string,
  profilePhoto: string | null,
  galleryPhotos: (string | null)[]
): Promise<void> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return;

  const hasPhotos = Boolean(profilePhoto || galleryPhotos.some(Boolean));
  if (!hasPhotos) return;

  const key = getStorageKey(normalized);
  const payload: PendingPhotosPayload = {
    profilePhoto,
    galleryPhotos,
  };

  try {
    const db = await openPendingDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(payload, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback to localStorage below
  }

  try {
    window.localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // Ignore localStorage quota if IndexedDB already persisted it
  }
}

export async function loadPendingRegistrationPhotos(
  email: string
): Promise<PendingPhotosPayload | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  const key = getStorageKey(normalized);

  try {
    const db = await openPendingDb();
    const record = await new Promise<PendingPhotosPayload | undefined>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result as PendingPhotosPayload | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (record && (record.profilePhoto || record.galleryPhotos?.some(Boolean))) {
      return record;
    }
  } catch {
    // Ignore and check localStorage/sessionStorage
  }

  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      const raw = storage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as PendingPhotosPayload;
        if (parsed && (parsed.profilePhoto || parsed.galleryPhotos?.some(Boolean))) {
          return parsed;
        }
      }
    } catch {
      // Ignore parse/access errors
    }
  }

  return null;
}

export async function clearPendingRegistrationPhotos(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return;
  const key = getStorageKey(normalized);

  try {
    const db = await openPendingDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // Ignore
  }

  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore
  }
}
