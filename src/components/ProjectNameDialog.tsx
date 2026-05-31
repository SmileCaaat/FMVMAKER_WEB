import { useState } from 'react';

interface ProjectNameDialogProps {
  title: string;
  defaultName: string;
  confirmLabel: string;
  onConfirm: (name: string) => void;
  onCancel: () => void;
}

export default function ProjectNameDialog({
  title,
  defaultName,
  confirmLabel,
  onConfirm,
  onCancel,
}: ProjectNameDialogProps) {
  const [name, setName] = useState(defaultName);

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <p className="hint">将选择本地文件夹作为项目根目录，并自动创建 Assets/video、Assets/image、Assets/text、Assets/audio</p>
        <label className="field">
          <span className="field-label">项目名称</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') onConfirm(name.trim() || defaultName);
              if (e.key === 'Escape') onCancel();
            }}
          />
        </label>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onCancel}>
            取消
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onConfirm(name.trim() || defaultName)}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
