'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function getMediaLibraryPath() {
  const dataDir = process.env.TRIMIX_DATA_DIR
    ? path.resolve(process.env.TRIMIX_DATA_DIR)
    : path.join(__dirname, '../../data');
  return path.join(dataDir, 'trimix-media-library.json');
}

function readStore() {
  const filePath = getMediaLibraryPath();
  if (!fs.existsSync(filePath)) return { byOwner: {} };
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (parsed && typeof parsed === 'object' && parsed.byOwner && typeof parsed.byOwner === 'object') {
      return parsed;
    }
  } catch {}
  return { byOwner: {} };
}

function writeStore(store) {
  const filePath = getMediaLibraryPath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(store, null, 2), 'utf8');
}

function ensureOwnerBucket(store, ownerId) {
  const key = String(ownerId || 'default').trim() || 'default';
  if (!store.byOwner[key] || typeof store.byOwner[key] !== 'object') {
    store.byOwner[key] = { folders: [], images: [] };
  }
  if (!Array.isArray(store.byOwner[key].folders)) store.byOwner[key].folders = [];
  if (!Array.isArray(store.byOwner[key].images)) store.byOwner[key].images = [];
  return store.byOwner[key];
}

function sanitizeFolderName(name) {
  return String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
}

function getMediaLibrary(ownerId, folderId = null) {
  const store = readStore();
  const bucket = ensureOwnerBucket(store, ownerId);
  const counts = {};
  let unfiledCount = 0;
  for (const img of bucket.images) {
    const fid = String(img.folderId || '').trim();
    if (!fid) unfiledCount += 1;
    else counts[fid] = (counts[fid] || 0) + 1;
  }
  const folders = bucket.folders.map((f) => ({
    ...f,
    imageCount: counts[f.id] || 0
  }));
  let images = [...bucket.images];
  if (folderId !== null && folderId !== undefined && folderId !== 'all') {
    const target = folderId === 'unfiled' ? '' : String(folderId).trim();
    images = images.filter((img) => String(img.folderId || '').trim() === target);
  }
  images.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return {
    folders,
    images,
    totalImages: bucket.images.length,
    unfiledCount
  };
}

function createMediaFolder(ownerId, name) {
  const cleanName = sanitizeFolderName(name);
  if (!cleanName) throw new Error('Escribe un nombre para la carpeta.');
  const store = readStore();
  const bucket = ensureOwnerBucket(store, ownerId);
  const exists = bucket.folders.find((f) => f.name.toLowerCase() === cleanName.toLowerCase());
  if (exists) return exists;
  const folder = {
    id: `fld-${crypto.randomBytes(5).toString('hex')}`,
    name: cleanName,
    createdAt: new Date().toISOString()
  };
  bucket.folders.push(folder);
  writeStore(store);
  return { ...folder, imageCount: 0 };
}

function renameMediaFolder(ownerId, folderId, newName) {
  const cleanName = sanitizeFolderName(newName);
  if (!cleanName) throw new Error('Escribe un nombre válido para la carpeta.');
  const store = readStore();
  const bucket = ensureOwnerBucket(store, ownerId);
  const folder = bucket.folders.find((f) => f.id === String(folderId || '').trim());
  if (!folder) throw new Error('Carpeta no encontrada.');
  folder.name = cleanName;
  folder.updatedAt = new Date().toISOString();
  writeStore(store);
  return folder;
}

function deleteMediaFolder(ownerId, folderId) {
  const fid = String(folderId || '').trim();
  const store = readStore();
  const bucket = ensureOwnerBucket(store, ownerId);
  const idx = bucket.folders.findIndex((f) => f.id === fid);
  if (idx < 0) throw new Error('Carpeta no encontrada.');
  const [removed] = bucket.folders.splice(idx, 1);
  // Mantener las imágenes a salvo en la raíz ("Sin carpeta")
  for (const img of bucket.images) {
    if (img.folderId === fid) img.folderId = '';
  }
  writeStore(store);
  return removed;
}

function addMediaImage(ownerId, { url, filename, originalName = '', folderId = '', mimeType = 'image/jpeg', sizeBytes = 0 } = {}) {
  const cleanUrl = String(url || '').trim();
  if (!cleanUrl) throw new Error('URL de imagen requerida.');
  const store = readStore();
  const bucket = ensureOwnerBucket(store, ownerId);
  const existing = bucket.images.find((i) => i.url === cleanUrl);
  const validFolderId = folderId && bucket.folders.some((f) => f.id === String(folderId).trim())
    ? String(folderId).trim()
    : '';
  if (existing) {
    if (validFolderId) existing.folderId = validFolderId;
    if (originalName) existing.originalName = String(originalName).slice(0, 120);
    writeStore(store);
    return existing;
  }
  const item = {
    id: `img-${crypto.randomBytes(6).toString('hex')}`,
    url: cleanUrl,
    filename: String(filename || path.basename(cleanUrl.split('?')[0])).trim(),
    originalName: String(originalName || filename || 'Imagen de producto').trim().slice(0, 120),
    folderId: validFolderId,
    mimeType: String(mimeType || 'image/jpeg').trim(),
    sizeBytes: Number(sizeBytes || 0),
    createdAt: new Date().toISOString()
  };
  bucket.images.unshift(item);
  writeStore(store);
  return item;
}

function updateMediaImage(ownerId, imageId, { folderId, originalName } = {}) {
  const id = String(imageId || '').trim();
  const store = readStore();
  const bucket = ensureOwnerBucket(store, ownerId);
  const img = bucket.images.find((i) => i.id === id);
  if (!img) throw new Error('Imagen no encontrada en tu biblioteca.');
  if (folderId !== undefined) {
    const cleanFid = String(folderId || '').trim();
    if (!cleanFid || cleanFid === 'unfiled') {
      img.folderId = '';
    } else {
      const okFolder = bucket.folders.some((f) => f.id === cleanFid);
      if (!okFolder) throw new Error('La carpeta destino no existe.');
      img.folderId = cleanFid;
    }
  }
  if (originalName !== undefined) {
    const cleanName = String(originalName || '').trim().slice(0, 120);
    if (cleanName) img.originalName = cleanName;
  }
  img.updatedAt = new Date().toISOString();
  writeStore(store);
  return img;
}

function deleteMediaImage(ownerId, imageId) {
  const id = String(imageId || '').trim();
  const store = readStore();
  const bucket = ensureOwnerBucket(store, ownerId);
  const idx = bucket.images.findIndex((i) => i.id === id);
  if (idx < 0) throw new Error('Imagen no encontrada en tu biblioteca.');
  const [removed] = bucket.images.splice(idx, 1);
  writeStore(store);
  return removed;
}

function isMediaFileReferenced(filename) {
  const safe = String(filename || '').trim();
  if (!safe) return false;
  const store = readStore();
  for (const bucket of Object.values(store.byOwner || {})) {
    for (const img of (bucket?.images || [])) {
      let f = String(img?.filename || '');
      try { f = decodeURIComponent(f); } catch {}
      if (f === safe) return true;
    }
  }
  return false;
}

module.exports = {
  getMediaLibrary,
  createMediaFolder,
  renameMediaFolder,
  deleteMediaFolder,
  addMediaImage,
  updateMediaImage,
  deleteMediaImage,
  isMediaFileReferenced
};
