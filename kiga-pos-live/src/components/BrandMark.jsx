import React from 'react';

export function BrandMark({ subtitle = 'POS & Table QR', compact = false }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`${
          compact ? 'h-9 w-9' : 'h-11 w-11'
        } rounded-xl bg-gradient-to-br from-[#0F9D9A] to-[#0B7E7B] flex items-center justify-center shadow-sm shadow-teal-900/15 shrink-0`}
      >
        <svg viewBox="0 0 32 32" className={compact ? 'h-5 w-5' : 'h-6 w-6'} fill="none">
          <path d="M11 16l5 12 5-12H11z" fill="#F59E0B" />
          <circle cx="16" cy="11.5" r="5.5" fill="#FFFFFF" />
          <circle cx="12" cy="14" r="3.6" fill="#CCFBF1" />
          <circle cx="20" cy="14" r="3.6" fill="#FEF3C7" />
          <circle cx="16" cy="6.2" r="2" fill="#FB7185" />
        </svg>
      </div>
      <div className="leading-tight">
        <p className={`${compact ? 'text-sm sm:text-base' : 'text-lg'} font-extrabold tracking-tight text-[#1E293B]`}>
          Kiga <span className="text-[#0F9D9A]">Ice-cream</span>
        </p>
        {subtitle && (
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
