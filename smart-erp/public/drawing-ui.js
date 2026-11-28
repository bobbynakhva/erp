/**
 * SMART ERP - Shared Engineering Drawing Upload & Viewer Helper
 * Used by Recipe Card (recipe.js) and Route Card (traveler.js).
 */
(function () {
  'use strict';

  const MAX_DRAWING_BYTES = 5_500_000;
  const ALLOWED_EXTS = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'];

  function escapeHtml(text) {
    return String(text || '').replace(/[&<>"']/g, (m) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[m]);
  }

  function formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (!n) return '';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const idx = result.indexOf(',');
        resolve(idx >= 0 ? result.slice(idx + 1) : result);
      };
      reader.onerror = () => reject(new Error('Could not read selected file.'));
      reader.readAsDataURL(file);
    });
  }

  async function uploadDrawingFile(file, { recipeId = 0, travelerId = 0 } = {}) {
    if (!file) throw new Error('Choose a file first.');
    const lower = String(file.name || '').toLowerCase();
    if (!ALLOWED_EXTS.some((ext) => lower.endsWith(ext))) {
      throw new Error('Only PDF, PNG, JPG, and WEBP drawing files are supported.');
    }
    if (file.size > MAX_DRAWING_BYTES) {
      throw new Error('Drawing file exceeds 5.5 MB limit.');
    }

    const base64 = await readFileAsBase64(file);
    const res = await fetch('/api/drawings/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: file.name,
        data: base64,
        recipeId: Number(recipeId) || 0,
        travelerId: Number(travelerId) || 0
      })
    });
    const json = await res.json();
    if (!res.ok || !json.ok || !json.drawing) {
      throw new Error(json.message || json.error || 'Failed to upload drawing.');
    }
    return json.drawing;
  }

  async function detachDrawingFile({ recipeId = 0, travelerId = 0, drawingId = 0 } = {}) {
    const res = await fetch('/api/drawings/detach', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipeId: Number(recipeId) || 0,
        travelerId: Number(travelerId) || 0,
        drawingId: Number(drawingId) || 0
      })
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      throw new Error(json.message || json.error || 'Failed to remove drawing.');
    }
    return true;
  }

  function openDrawingViewerModal({ drawingId, fileName = 'Engineering Drawing', mimeType = '' }) {
    const did = Number(drawingId) || 0;
    if (!did) return;

    const existing = document.getElementById('erp-drawing-viewer-modal');
    if (existing) existing.remove();

    const fileUrl = `/api/drawings/file?id=${encodeURIComponent(did)}`;
    const isPdf = String(mimeType).toLowerCase() === 'application/pdf' || String(fileName).toLowerCase().endsWith('.pdf');

    const bodyHtml = isPdf
      ? `<iframe src="${fileUrl}" style="width: 100%; height: 74vh; border: 1px solid #cbd5e1; border-radius: 4px; background: #fff;"></iframe>`
      : `<div style="text-align: center; background: #f8fafc; padding: 12px; border-radius: 4px; border: 1px solid #cbd5e1; max-height: 74vh; overflow: auto;">
           <img src="${fileUrl}" alt="${escapeHtml(fileName)}" style="max-width: 100%; max-height: 70vh; object-fit: contain; display: block; margin: 0 auto;">
         </div>`;

    const modal = document.createElement('div');
    modal.id = 'erp-drawing-viewer-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.72);z-index:99999;display:flex;align-items:center;justify-content:center;padding:18px;';
    modal.innerHTML = `
      <div style="background:#fff;width:min(980px,96vw);border-radius:8px;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,0.4);border:1.5px solid #0f766e;">
        <div style="background:#0f766e;color:#fff;padding:10px 14px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <div style="font-weight:700;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            Engineering Drawing: ${escapeHtml(fileName)}
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <a href="${fileUrl}" target="_blank" rel="noopener" style="background:#fff;color:#0f766e;text-decoration:none;font-weight:700;font-size:11.5px;padding:4px 10px;border-radius:4px;">Open in New Tab</a>
            <button type="button" id="drg-viewer-close" style="background:transparent;border:1px solid rgba(255,255,255,0.5);color:#fff;font-size:14px;font-weight:700;padding:2px 8px;border-radius:4px;cursor:pointer;">X</button>
          </div>
        </div>
        <div style="padding:12px;">${bodyHtml}</div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeModal = () => {
      document.removeEventListener('keydown', onEsc);
      modal.remove();
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') closeModal();
    };
    document.addEventListener('keydown', onEsc);
    modal.querySelector('#drg-viewer-close')?.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
  }

  function renderDrawingWidgetHtml({
    prefix,
    drawingId,
    fileName,
    mimeType,
    fileSize,
    sourceBadge = '',
    title = 'Engineering Drawing (PDF / PNG / JPG / WEBP)',
    allowRemove = true
  }) {
    const did = Number(drawingId) || 0;
    const isImg = did > 0 && String(mimeType || '').startsWith('image/');
    const sizeText = formatBytes(fileSize);

    return `
      <div style="border: 1.5px dashed #94a3b8; border-radius: 6px; padding: 10px 12px; background: #f8fafc; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
        <div style="display: flex; align-items: center; gap: 10px; min-width: 220px; flex: 1;">
          ${isImg ? `<img src="/api/drawings/file?id=${did}" alt="Drawing preview" style="width: 52px; height: 42px; object-fit: cover; border-radius: 4px; border: 1px solid #cbd5e1; background: #fff; cursor: pointer;" id="${prefix}-drg-thumb">` : ''}
          <div>
            <div style="font-size: 11px; font-weight: 700; color: #334155;">
              ${escapeHtml(title)}
              ${sourceBadge ? `<span style="margin-left: 6px; font-size: 10px; padding: 1px 6px; border-radius: 3px; background: #e0f2fe; color: #0369a1;">${escapeHtml(sourceBadge)}</span>` : ''}
            </div>
            <div id="${prefix}-drg-meta" style="font-size: 11.5px; color: ${did ? '#0f766e' : '#64748b'}; font-weight: ${did ? '700' : '400'}; margin-top: 2px;">
              ${did ? `${escapeHtml(fileName || 'Attached Drawing')}${sizeText ? ` (${sizeText})` : ''}` : 'No drawing attached yet'}
            </div>
          </div>
        </div>
        <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
          <input type="file" id="${prefix}-drg-input" accept=".pdf,.png,.jpg,.jpeg,.webp" style="display: none;">
          ${did ? `<button type="button" id="${prefix}-drg-view" style="background: #0f766e; color: #fff; border: none; border-radius: 4px; padding: 5px 10px; font-size: 11px; font-weight: 700; cursor: pointer;">View Drawing</button>` : ''}
          <button type="button" id="${prefix}-drg-upload" style="background: #334155; color: #fff; border: none; border-radius: 4px; padding: 5px 10px; font-size: 11px; font-weight: 700; cursor: pointer;">${did ? 'Replace Drawing' : 'Upload Drawing'}</button>
          ${did && allowRemove ? `<button type="button" id="${prefix}-drg-remove" style="background: #fee2e2; color: #dc2626; border: 1px solid #fca5a5; border-radius: 4px; padding: 5px 8px; font-size: 11px; font-weight: 700; cursor: pointer;">Remove</button>` : ''}
        </div>
      </div>
    `;
  }

  function wireDrawingWidget({
    prefix,
    drawingId,
    fileName,
    mimeType,
    recipeId = 0,
    travelerId = 0,
    onUploaded,
    onRemoved
  }) {
    const inp = document.getElementById(`${prefix}-drg-input`);
    const btnUpload = document.getElementById(`${prefix}-drg-upload`);
    const btnView = document.getElementById(`${prefix}-drg-view`);
    const thumb = document.getElementById(`${prefix}-drg-thumb`);
    const btnRemove = document.getElementById(`${prefix}-drg-remove`);

    const openViewer = () => openDrawingViewerModal({ drawingId, fileName, mimeType });
    if (btnView) btnView.addEventListener('click', openViewer);
    if (thumb) thumb.addEventListener('click', openViewer);

    if (btnUpload && inp) {
      btnUpload.addEventListener('click', () => inp.click());
      inp.addEventListener('change', async () => {
        const file = inp.files?.[0];
        if (!file) return;
        const origText = btnUpload.textContent;
        btnUpload.disabled = true;
        btnUpload.textContent = 'Uploading...';
        try {
          const drawing = await uploadDrawingFile(file, { recipeId, travelerId });
          if (typeof onUploaded === 'function') await onUploaded(drawing);
        } catch (err) {
          alert(err.message || 'Drawing upload failed');
        } finally {
          btnUpload.disabled = false;
          btnUpload.textContent = origText;
          inp.value = '';
        }
      });
    }

    if (btnRemove) {
      btnRemove.addEventListener('click', async () => {
        if (!confirm('Remove this attached drawing?')) return;
        btnRemove.disabled = true;
        try {
          await detachDrawingFile({ recipeId, travelerId, drawingId });
          if (typeof onRemoved === 'function') await onRemoved();
        } catch (err) {
          alert(err.message || 'Could not remove drawing');
          btnRemove.disabled = false;
        }
      });
    }
  }

  window.TambaDrawings = {
    uploadDrawingFile,
    detachDrawingFile,
    openDrawingViewerModal,
    formatBytes,
    renderDrawingWidgetHtml,
    wireDrawingWidget
  };
})();
