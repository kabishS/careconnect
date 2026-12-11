import React, { useEffect, useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { LanguageSelector } from '../components/LanguageSelector';
import { useCareConnect } from '../context/CareConnectContext';
import {
  CATEGORY_META,
  getCategoryMeta,
  getLanguageOption,
  getTodayDateStr,
  loadCustomCategories,
  saveCustomCategories,
} from '../data/categories';
import { translateTextWithGroq } from '../services/groqVoiceService';
import { speechService } from '../services/speechService';
import { getIstClock } from '../utils/formatters';

export const SetReminderScreen = () => {
  const {
    familyMembers,
    reminders,
    editingReminderId,
    preselectedMemberId,
    settings,
    isPhoneRegistered,
    saveReminder,
    navigate,
    ringReceiverNow,
  } = useCareConnect();

  const existingReminder = useMemo(
    () => reminders.find((r) => r.id === editingReminderId),
    [reminders, editingReminderId],
  );

  const initialMember = useMemo(() => {
    if (existingReminder) {
      return familyMembers.find((m) => m.id === existingReminder.memberId) || familyMembers[0];
    }
    if (preselectedMemberId) {
      return familyMembers.find((m) => m.id === preselectedMemberId) || familyMembers[0];
    }
    return familyMembers[0];
  }, [existingReminder, familyMembers, preselectedMemberId]);

  const [selectedMemberId, setSelectedMemberId] = useState(initialMember?.id || '');
  const [phone, setPhone] = useState(existingReminder?.memberPhone || initialMember?.phone || '');
  const [customCategories, setCustomCategories] = useState(() => {
    const saved = loadCustomCategories();
    if (
      existingReminder?.category &&
      !(existingReminder.category in CATEGORY_META) &&
      !saved.includes(existingReminder.category)
    ) {
      return [...saved, existingReminder.category];
    }
    return saved;
  });
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [category, setCategory] = useState(existingReminder?.category || 'medicine');
  const [title, setTitle] = useState(
    existingReminder?.title ||
      getCategoryMeta(existingReminder?.category || 'medicine').defaultTitle,
  );
  const [messageEn, setMessageEn] = useState(
    existingReminder?.messageEn ||
      getCategoryMeta(existingReminder?.category || 'medicine').buildMessageEn(
        initialMember?.shortName || 'Loved One',
      ),
  );
  const [messageTa, setMessageTa] = useState(
    existingReminder?.messageTa ||
      getCategoryMeta(existingReminder?.category || 'medicine').buildMessageByLang(
        existingReminder?.language ||
          (preselectedMemberId ? initialMember?.preferredLanguage : settings.defaultLanguage) ||
          'en',
        initialMember?.shortName || 'Loved One',
      ),
  );
  const [date, setDate] = useState(existingReminder?.date || getTodayDateStr());
  const [time, setTime] = useState(existingReminder?.time || '14:00');
  const [repeat, setRepeat] = useState(existingReminder?.repeat || 'daily');
  const [language, setLanguage] = useState(
    existingReminder?.language ||
      (preselectedMemberId ? initialMember?.preferredLanguage : settings.defaultLanguage) ||
      'en',
  );

  const [saving, setSaving] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [savedReminder, setSavedReminder] = useState(null);
  const [voicePreviewing, setVoicePreviewing] = useState(false);

  useEffect(() => {
    if (!selectedMemberId && familyMembers.length > 0) {
      const first = familyMembers[0];
      const meta = getCategoryMeta(category);
      setSelectedMemberId(first.id);
      setPhone(first.phone);
      setLanguage(first.preferredLanguage);
      setMessageEn(meta.buildMessageEn(first.shortName));
      setMessageTa(meta.buildMessageByLang(first.preferredLanguage, first.shortName));
    }
  }, [familyMembers, selectedMemberId, category]);

  const selectedMember =
    familyMembers.find((m) => m.id === selectedMemberId) || familyMembers[0];

  const handleSelectMember = (memberId) => {
    const member = familyMembers.find((m) => m.id === memberId);
    if (!member) return;
    const meta = getCategoryMeta(category);
    setSelectedMemberId(member.id);
    setPhone(member.phone);
    setLanguage(member.preferredLanguage);
    setMessageEn(meta.buildMessageEn(member.shortName));
    setMessageTa(meta.buildMessageByLang(member.preferredLanguage, member.shortName));
    setSavedReminder(null);
  };

  const handleSelectCategory = (cat) => {
    setCategory(cat);
    const shortName = selectedMember?.shortName || 'Loved One';
    const meta = getCategoryMeta(cat);
    if (!existingReminder) {
      setTitle(meta.defaultTitle);
      setMessageEn(meta.buildMessageEn(shortName));
      setMessageTa(meta.buildMessageByLang(language, shortName));
    }
    setSavedReminder(null);
  };

  const handleAddCustomCategory = (rawName) => {
    const clean = (rawName ?? customInput).trim();
    if (!clean) return;
    const existsBuiltIn = Object.keys(CATEGORY_META).find(
      (k) => CATEGORY_META[k].label.toLowerCase() === clean.toLowerCase(),
    );
    if (existsBuiltIn) {
      handleSelectCategory(existsBuiltIn);
      setShowCustomInput(false);
      setCustomInput('');
      return;
    }
    const existingCustom = customCategories.find((c) => c.toLowerCase() === clean.toLowerCase());
    const targetName = existingCustom || clean;
    if (!existingCustom) {
      const next = [...customCategories, clean];
      setCustomCategories(next);
      saveCustomCategories(next);
    }
    handleSelectCategory(targetName);
    setShowCustomInput(false);
    setCustomInput('');
  };

  const handleRemoveCustomCategory = (name) => {
    const next = customCategories.filter((c) => c !== name);
    setCustomCategories(next);
    saveCustomCategories(next);
    if (category === name) {
      handleSelectCategory('medicine');
    }
  };

  const handleSelectLanguage = (nextLang) => {
    setLanguage(nextLang);
    const shortName = selectedMember?.shortName || 'Loved One';
    const meta = getCategoryMeta(category);
    if (!existingReminder && nextLang !== 'en') {
      setMessageTa(meta.buildMessageByLang(nextLang, shortName));
    }
    setSavedReminder(null);
  };

  const handleTranslateWithGroq = async () => {
    if (language === 'en' || !messageEn.trim()) return;
    setTranslating(true);
    try {
      const translated = await translateTextWithGroq({
        text: messageEn,
        targetLanguage: language,
      });
      setMessageTa(translated);
    } finally {
      setTranslating(false);
    }
  };

  const handleSetOneMinuteFromNow = () => {
    const nextIst = getIstClock(new Date(Date.now() + 60 * 1000));
    setDate(nextIst.dateStr);
    setTime(nextIst.hhmm);
    setRepeat('once');
  };

  const handlePreviewVoice = () => {
    if (voicePreviewing) {
      speechService.stop();
      setVoicePreviewing(false);
      return;
    }
    speechService.speak({
      textEn: messageEn,
      textTa: messageTa,
      language,
      speed: settings.speakingSpeed,
      onStart: () => setVoicePreviewing(true),
      onEnd: () => setVoicePreviewing(false),
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!selectedMember) {
      setSaveError('Please add a family member first before scheduling a reminder.');
      return;
    }

    const catMeta = getCategoryMeta(category);
    setSaving(true);
    setSaveError(null);
    try {
      const saved = await saveReminder({
        id: existingReminder?.id,
        memberId: selectedMember.id,
        memberName: selectedMember.name,
        memberPhone: phone.trim() || selectedMember.phone,
        title: title.trim() || catMeta.defaultTitle,
        messageEn: messageEn.trim() || catMeta.buildMessageEn(selectedMember.shortName),
        messageTa:
          messageTa.trim() || catMeta.buildMessageByLang(language, selectedMember.shortName),
        category,
        date,
        time,
        repeat,
        language,
        status: 'upcoming',
        lastTriggeredKey: undefined,
      });
      setSavedReminder(saved);
      speechService.stop();
      navigate('reminders');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save reminder.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="cc-app-shell pb-5">
      <header className="sticky-top bg-white border-bottom px-3 py-2 d-flex align-items-center justify-content-between" style={{ zIndex: 20 }}>
        <button
          type="button"
          onClick={() => {
            speechService.stop();
            navigate(editingReminderId ? 'reminders' : 'home');
          }}
          aria-label="Back"
          className="btn rounded-circle d-flex align-items-center justify-content-center"
          style={{ width: '48px', height: '48px', backgroundColor: 'var(--cc-surface-soft)' }}
        >
          <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
            arrow_back
          </span>
        </button>
        <h1 className="h5 fw-bold mb-0">{existingReminder ? 'Edit Reminder' : 'Set Reminder'}</h1>
        <div style={{ width: '48px' }} aria-hidden="true" />
      </header>

      <main className="px-3 pt-3 d-flex flex-column gap-3">
        {familyMembers.length === 0 ? (
          <div className="cc-card p-4 text-center d-flex flex-column align-items-center gap-3">
            <span className="material-symbols-outlined" style={{ fontSize: '40px', color: 'var(--cc-primary)' }} aria-hidden="true">
              group_add
            </span>
            <div>
              <h2 className="h5 fw-bold">Add a Family Member First</h2>
              <p className="small text-secondary mb-0">
                Add your parent, partner, or child so you can schedule personalized voice calls for them.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('family')}
              className="btn cc-btn-primary w-100"
              style={{ minHeight: '52px' }}
            >
              Go to Family Members
            </button>
          </div>
        ) : (
          <form onSubmit={handleSave} className="d-flex flex-column gap-3">
            {/* Family Member Selection */}
            <section className="d-flex flex-column gap-2">
              <span className="fw-bold small">Select Family Member</span>
              <div className="row g-2">
                {familyMembers.map((member) => {
                  const selected = member.id === selectedMember?.id;
                  return (
                    <div key={member.id} className="col-6">
                      <button
                        type="button"
                        onClick={() => handleSelectMember(member.id)}
                        className={`btn w-100 p-2 d-flex align-items-center gap-2 text-start cc-choice-tile ${
                          selected ? 'active' : ''
                        }`}
                        style={{ minHeight: '56px' }}
                      >
                        <Avatar src={member.avatarUrl} name={member.name} size={40} />
                        <div className="min-w-0">
                          <div className="fw-bold small text-truncate">{member.shortName}</div>
                          <div className="text-secondary text-truncate" style={{ fontSize: '0.72rem' }}>
                            {member.relationship}
                          </div>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Mobile, Title, Spoken Text */}
            <section className="cc-card p-3 d-flex flex-column gap-3">
              <div>
                <label htmlFor="cc-rem-phone" className="form-label fw-bold small mb-1">
                  Registered Mobile Number
                </label>
                <div className="input-group">
                  <span className="input-group-text bg-white" style={{ borderRadius: '12px 0 0 12px' }}>
                    <span className="material-symbols-outlined" style={{ color: 'var(--cc-primary)', fontSize: '20px' }} aria-hidden="true">
                      call
                    </span>
                  </span>
                  <input
                    id="cc-rem-phone"
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="form-control cc-form-control cc-font-mono"
                    style={{ borderRadius: '0 12px 12px 0' }}
                  />
                </div>
                {phone.trim().length >= 7 && (
                  <span
                    className="d-inline-flex align-items-center gap-1 small fw-bold mt-1"
                    style={{ color: isPhoneRegistered(phone) ? 'var(--cc-success)' : 'var(--cc-warning)' }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '15px' }} aria-hidden="true">
                      {isPhoneRegistered(phone) ? 'check_circle' : 'warning'}
                    </span>
                    <span>
                      {isPhoneRegistered(phone)
                        ? 'Registered on CareConnect — will sync & ring their screen'
                        : 'No CareConnect account signed in with this number yet'}
                    </span>
                  </span>
                )}
              </div>

              <div>
                <label htmlFor="cc-rem-title" className="form-label fw-bold small mb-1">
                  Reminder Title
                </label>
                <input
                  id="cc-rem-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Morning Medicine"
                  className="form-control cc-form-control"
                />
              </div>

              <div>
                <div className="d-flex align-items-center justify-content-between mb-1">
                  <label htmlFor="cc-rem-en" className="form-label fw-bold small mb-0">
                    Spoken Message ({language === 'ta' ? 'English Subtitle' : 'English'})
                  </label>
                  <button
                    type="button"
                    onClick={handlePreviewVoice}
                    className="btn cc-btn-soft btn-sm rounded-pill d-inline-flex align-items-center gap-1 px-2"
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '15px' }} aria-hidden="true">
                      {voicePreviewing ? 'stop_circle' : 'volume_up'}
                    </span>
                    <span>{voicePreviewing ? 'Stop' : 'Preview Voice'}</span>
                  </button>
                </div>
                <textarea
                  id="cc-rem-en"
                  rows={3}
                  value={messageEn}
                  onChange={(e) => setMessageEn(e.target.value)}
                  placeholder="Write what CareConnect should say on the call..."
                  className="form-control cc-form-control"
                />
              </div>

              {language !== 'en' && (
                <div>
                  <div className="d-flex align-items-center justify-content-between mb-1">
                    <label htmlFor="cc-rem-local" className="form-label fw-bold small mb-0" style={{ color: 'var(--cc-primary)' }}>
                      {getLanguageOption(language).label} Spoken Message ({getLanguageOption(language).nativeLabel})
                    </label>
                    <button
                      type="button"
                      disabled={translating}
                      onClick={() => void handleTranslateWithGroq()}
                      className="btn cc-btn-soft btn-sm rounded-pill d-inline-flex align-items-center gap-1 px-2"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '15px' }} aria-hidden="true">
                        auto_awesome
                      </span>
                      <span>{translating ? 'Translating...' : 'AI Translate'}</span>
                    </button>
                  </div>
                  <textarea
                    id="cc-rem-local"
                    rows={3}
                    value={messageTa}
                    onChange={(e) => setMessageTa(e.target.value)}
                    placeholder={`Write message in ${getLanguageOption(language).label}...`}
                    className="form-control cc-form-control border-primary"
                  />
                </div>
              )}
            </section>

            {/* Category Selection */}
            <section className="d-flex flex-column gap-2">
              <div className="d-flex align-items-center justify-content-between">
                <span className="fw-bold small">Category</span>
                <button
                  type="button"
                  onClick={() => setShowCustomInput((v) => !v)}
                  className="btn btn-link btn-sm p-0 fw-bold text-decoration-none d-inline-flex align-items-center gap-1"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '16px' }} aria-hidden="true">
                    {showCustomInput ? 'close' : 'add'}
                  </span>
                  <span>{showCustomInput ? 'Cancel' : 'Make Your Own'}</span>
                </button>
              </div>

              {showCustomInput && (
                <div className="cc-card p-2 border-primary d-flex flex-column gap-2">
                  <div className="d-flex align-items-center gap-2">
                    <input
                      type="text"
                      value={customInput}
                      onChange={(e) => setCustomInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomCategory();
                        }
                      }}
                      placeholder="e.g., Eat Food, Do the Work"
                      className="form-control cc-form-control form-control-sm"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddCustomCategory()}
                      className="btn cc-btn-primary btn-sm px-3"
                      style={{ minHeight: '44px' }}
                    >
                      Add
                    </button>
                  </div>
                  <div className="d-flex flex-wrap gap-1">
                    {['Eat Food', 'Do the Work', 'Take Rest', 'Doctor Visit'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleAddCustomCategory(preset)}
                        className="btn cc-btn-soft btn-sm rounded-pill px-2"
                      >
                        + {preset}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="row g-2">
                {Object.keys(CATEGORY_META).map((catKey) => {
                  const meta = CATEGORY_META[catKey];
                  const active = category === catKey;
                  return (
                    <div key={catKey} className="col-6">
                      <button
                        type="button"
                        onClick={() => handleSelectCategory(catKey)}
                        className={`btn w-100 d-flex align-items-center gap-2 cc-choice-tile px-2 ${
                          active ? 'active' : ''
                        }`}
                        style={{ minHeight: '52px' }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
                          {meta.icon}
                        </span>
                        <span className="text-truncate small">{meta.label}</span>
                      </button>
                    </div>
                  );
                })}

                {customCategories.map((customName) => {
                  const meta = getCategoryMeta(customName);
                  const active = category === customName;
                  return (
                    <div key={customName} className="col-6">
                      <div
                        className={`d-flex align-items-center justify-content-between cc-choice-tile px-2 ${
                          active ? 'active' : ''
                        }`}
                        style={{ minHeight: '52px' }}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectCategory(customName)}
                          className="btn p-0 border-0 d-flex align-items-center gap-2 min-w-0 flex-grow-1 text-start fw-bold small"
                          style={{ color: 'inherit' }}
                        >
                          <span className="material-symbols-outlined flex-shrink-0" style={{ fontSize: '20px' }} aria-hidden="true">
                            {meta.icon}
                          </span>
                          <span className="text-truncate">{meta.label}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomCategory(customName)}
                          aria-label={`Delete ${customName} category`}
                          className="btn btn-sm p-0 border-0 opacity-75"
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: '16px' }} aria-hidden="true">
                            close
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}

                <div className="col-6">
                  <button
                    type="button"
                    onClick={() => setShowCustomInput(true)}
                    className="btn w-100 d-flex align-items-center gap-2 small fw-bold px-2"
                    style={{
                      minHeight: '52px',
                      borderRadius: '12px',
                      border: '1px dashed var(--cc-primary)',
                      color: 'var(--cc-primary)',
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
                      add_circle
                    </span>
                    <span>Own Task</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Date, Time (IST), Repeat, Language */}
            <section className="cc-card p-3 d-flex flex-column gap-3">
              <div className="row g-2">
                <div className="col-6">
                  <label htmlFor="cc-rem-date" className="form-label small fw-bold mb-1">Date</label>
                  <input
                    id="cc-rem-date"
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="form-control cc-form-control cc-font-mono"
                  />
                </div>
                <div className="col-6">
                  <div className="d-flex align-items-center justify-content-between mb-1">
                    <label htmlFor="cc-rem-time" className="form-label small fw-bold mb-0">Time (IST)</label>
                    <button
                      type="button"
                      onClick={handleSetOneMinuteFromNow}
                      className="btn btn-link btn-sm p-0 fw-bold text-decoration-none"
                    >
                      +1 min
                    </button>
                  </div>
                  <input
                    id="cc-rem-time"
                    type="time"
                    required
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="form-control cc-form-control cc-font-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="cc-rem-repeat" className="form-label small fw-bold mb-1">Repeat Frequency</label>
                <select
                  id="cc-rem-repeat"
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value)}
                  className="form-select cc-form-control"
                >
                  <option value="daily">Daily</option>
                  <option value="once">Once</option>
                  <option value="weekdays">Weekdays (Mon – Fri)</option>
                  <option value="weekly">Weekly</option>
                </select>
              </div>

              <div>
                <span className="form-label small fw-bold d-block mb-1">Voice Call Language</span>
                <LanguageSelector value={language} onChange={handleSelectLanguage} />
              </div>
            </section>

            {saveError && (
              <div role="alert" className="cc-alert-danger p-3 small fw-semibold">
                {saveError}
              </div>
            )}

            {savedReminder && (
              <div role="status" className="cc-alert-success p-3 d-flex align-items-center justify-content-between gap-2">
                <div className="d-flex align-items-center gap-2 min-w-0">
                  <span className="material-symbols-outlined flex-shrink-0" style={{ fontSize: '22px' }} aria-hidden="true">
                    check_circle
                  </span>
                  <span className="small fw-bold text-truncate">Saved to Supabase!</span>
                </div>
                <div className="d-flex align-items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => void ringReceiverNow(savedReminder)}
                    className="btn btn-success btn-sm rounded-pill fw-bold"
                  >
                    Ring Receiver
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('reminders')}
                    className="btn btn-link btn-sm p-0 fw-bold"
                  >
                    View
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="btn cc-btn-primary w-100 d-inline-flex align-items-center justify-content-center gap-2 shadow"
              style={{ minHeight: '56px' }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                alarm_add
              </span>
              <span>
                {saving ? 'Saving...' : existingReminder ? 'Update Reminder' : 'Save Reminder'}
              </span>
            </button>
          </form>
        )}
      </main>
    </div>
  );
};
