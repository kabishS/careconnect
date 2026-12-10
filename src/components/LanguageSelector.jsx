import React from 'react';
import { LANGUAGE_OPTIONS } from '../data/categories';

export const LanguageSelector = ({ value, onChange, compact = false }) => (
  <div className="row g-2">
    {LANGUAGE_OPTIONS.map((opt, idx) => {
      const active = value === opt.code;
      const isLastOdd = idx === LANGUAGE_OPTIONS.length - 1 && LANGUAGE_OPTIONS.length % 2 === 1;
      return (
        <div key={opt.code} className={isLastOdd ? 'col-12' : 'col-6'}>
          <button
            type="button"
            onClick={() => onChange(opt.code)}
            className={`btn w-100 d-flex align-items-center justify-content-center px-2 small fw-bold ${
              active ? 'cc-choice-pill-active shadow-sm' : 'cc-choice-tile'
            }`}
            style={{ minHeight: compact ? '44px' : '48px', borderRadius: '14px' }}
          >
            <span>
              {opt.code === 'en' ? opt.label : `${opt.label} (${opt.nativeLabel})`}
            </span>
          </button>
        </div>
      );
    })}
  </div>
);
