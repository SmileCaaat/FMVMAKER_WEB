import { useState } from 'react';
import type { PackAssetAnalysis } from '../lib/assetReferences';
import { formatPackBytes } from '../lib/assetReferences';

interface PackAssetCheckDialogProps {
  analysis: PackAssetAnalysis;
  onConfirm: (onlyReferenced: boolean) => void;
  onCancel: () => void;
}

export default function PackAssetCheckDialog({
  analysis,
  onConfirm,
  onCancel,
}: PackAssetCheckDialogProps) {
  const hasUnused = analysis.unreferenced.length > 0;
  const [onlyReferenced, setOnlyReferenced] = useState(hasUnused);

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal-card pack-asset-dialog" onClick={(e) => e.stopPropagation()}>
        <h3>打包前资源检查</h3>
        <p className="hint">
          Assets 中共 {analysis.totalCount} 个文件，已引用 {analysis.referenced.length} 个（
          {formatPackBytes(analysis.referencedBytes)}）
          {hasUnused
            ? `；未引用 ${analysis.unreferenced.length} 个（${formatPackBytes(analysis.unreferencedBytes)}）`
            : '。'}
        </p>

        {analysis.missing.length > 0 && (
          <div className="pack-asset-warning">
            <strong>缺少 {analysis.missing.length} 个被引用的文件</strong>
            <p className="hint">播放时可能无法正常显示，请检查路径或刷新资源列表。</p>
            <ul className="pack-asset-list pack-asset-list--missing">
              {analysis.missing.map((path) => (
                <li key={path}>{path}</li>
              ))}
            </ul>
          </div>
        )}

        {hasUnused && (
          <>
            <p className="hint">以下文件未在项目中被引用，默认不会打入 ZIP：</p>
            <ul className="pack-asset-list">
              {analysis.unreferenced.map((path) => (
                <li key={path}>{path}</li>
              ))}
            </ul>
            <label className="pack-asset-option">
              <input
                type="checkbox"
                checked={onlyReferenced}
                onChange={(e) => setOnlyReferenced(e.target.checked)}
              />
              <span>仅打包已引用资源（可节省约 {formatPackBytes(analysis.unreferencedBytes)}）</span>
            </label>
          </>
        )}

        {!hasUnused && !analysis.missing.length && (
          <p className="hint">所有 Assets 文件均已被项目引用，可直接打包。</p>
        )}

        <div className="modal-actions">
          <button type="button" className="btn" onClick={onCancel}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onConfirm(hasUnused ? onlyReferenced : true)}
          >
            开始打包
          </button>
        </div>
      </div>
    </div>
  );
}
