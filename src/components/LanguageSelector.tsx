import React from 'react';
import { LANGUAGE_OPTIONS } from '../data/categories';
import { VoiceLanguage } from '../types';

interface LanguageSelectorProps {
  value: VoiceLanguage;
  onChange: (lang: VoiceLanguage) => void;
  compact?: boolean;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  value,
  onChange,
  compact = false,
}) => (
  <div className="grid grid-cols-2 gap-gutter-sm">
    {LANGUAGE_OPTIONS.map((opt, idx) => {
      const active = value === opt.code;
      const isLastOdd = idx === LANGUAGE_OPTIONS.length - 1 && LANGUAGE_OPTIONS.length % 2 === 1;
      return (
        <button
          key={opt.code}
          type="button"
          onClick={() => onChange(opt.code)}
          className={`${compact ? 'min-h-11' : 'min-h-[48px]'} px-gutter-sm rounded-md font-label text-label-md flex items-center justify-center gap-gutter-xs transition-colors ${
            isLastOdd ? 'col-span-2' : ''
          } ${
            active
              ? 'bg-light-primary text-light-on-primary shadow-sm'
              : 'bg-light-surface border border-light-outline-variant text-light-on-surface hover:border-light-primary/50'
          }`}
        >
          <span>
            {opt.code === 'en' ? opt.label : `${opt.label} (${opt.nativeLabel})`}
          </span>
        </button>
      );
    })}
  </div>
);
