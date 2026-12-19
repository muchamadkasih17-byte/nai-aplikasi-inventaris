import React from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';

interface StaffVisibilityToggleProps {
  visible?: boolean;
  onToggle?: () => void;
  adminOnly?: boolean;
  compact?: boolean;
}

export const StaffVisibilityToggle: React.FC<StaffVisibilityToggleProps> = ({
  visible = false,
  onToggle,
  adminOnly = false,
  compact = false,
}) => {
  if (adminOnly || !onToggle) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-xl border border-[#8A22A7]/25 bg-[#F5EDFD] font-extrabold text-[#681882] ${
          compact ? 'px-2 py-0.5 text-[10px]' : 'min-h-[38px] px-3 py-1.5 text-xs'
        }`}
      >
        <Lock className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
        <span>{compact ? 'Khusus Admin' : 'Khusus Mode Admin'}</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      title={
        visible
          ? 'Klik untuk menyembunyikan menu ini dari Mode Staff'
          : 'Klik untuk menampilkan menu ini di Mode Staff'
      }
      className={`inline-flex items-center gap-1.5 rounded-xl border font-extrabold transition-colors ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'min-h-[38px] px-3 py-1.5 text-xs'
      } ${
        visible
          ? 'border-[#478A16]/40 bg-[#EEF7E2] text-[#2B5B0C] hover:bg-[#D9EEBE]'
          : 'border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200'
      }`}
    >
      {visible ? (
        <Eye className={compact ? 'h-3 w-3 text-[#478A16]' : 'h-3.5 w-3.5 text-[#478A16]'} />
      ) : (
        <EyeOff className={compact ? 'h-3 w-3 text-slate-500' : 'h-3.5 w-3.5 text-slate-500'} />
      )}
      <span>
        {compact
          ? visible
            ? 'Staff: Tampil'
            : 'Staff: Sembunyi'
          : visible
          ? 'Tampil di Menu Staff: YA'
          : 'Tampil di Menu Staff: TIDAK'}
      </span>
    </button>
  );
};
