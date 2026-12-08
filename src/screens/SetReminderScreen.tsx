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
import {
  BuiltInCategory,
  Reminder,
  ReminderCategory,
  RepeatFrequency,
  VoiceLanguage,
} from '../types';

export const SetReminderScreen: React.FC = () => {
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
  const [customCategories, setCustomCategories] = useState<string[]>(() => {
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
  const [category, setCategory] = useState<ReminderCategory>(
    existingReminder?.category || 'medicine',
  );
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
  const [repeat, setRepeat] = useState<RepeatFrequency>(existingReminder?.repeat || 'daily');
  const [language, setLanguage] = useState<VoiceLanguage>(
    existingReminder?.language ||
      (preselectedMemberId ? initialMember?.preferredLanguage : settings.defaultLanguage) ||
      'en',
  );

  const [saving, setSaving] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedReminder, setSavedReminder] = useState<Reminder | null>(null);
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

  const handleSelectMember = (memberId: string) => {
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

  const handleSelectCategory = (cat: ReminderCategory) => {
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

  const handleAddCustomCategory = (rawName?: string) => {
    const clean = (rawName ?? customInput).trim();
    if (!clean) return;
    const existsBuiltIn = (Object.keys(CATEGORY_META) as BuiltInCategory[]).find(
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

  const handleRemoveCustomCategory = (name: string) => {
    const next = customCategories.filter((c) => c !== name);
    setCustomCategories(next);
    saveCustomCategories(next);
    if (category === name) {
      handleSelectCategory('medicine');
    }
  };

  const handleSelectLanguage = (nextLang: VoiceLanguage) => {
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
    const d = new Date(Date.now() + 60 * 1000);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    setDate(`${y}-${m}-${day}`);
    setTime(`${hh}:${mm}`);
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

  const handleSave = async (e: React.FormEvent) => {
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
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save reminder.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body">
      <div className="min-h-screen w-full max-w-[390px] mx-auto flex flex-col pb-gutter-xl">
        {/* Contextual Task Flow Header */}
        <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant/60 px-page-margin py-gutter-sm flex items-center justify-between gap-gutter-sm">
          <button
            type="button"
            onClick={() => {
              speechService.stop();
              navigate(editingReminderId ? 'reminders' : 'home');
            }}
            aria-label="Back"
            className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
              arrow_back
            </span>
          </button>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            {existingReminder ? 'Edit Reminder' : 'Set Reminder'}
          </h1>
          <div className="w-12" aria-hidden="true" />
        </header>

        <main className="px-page-margin pt-gutter-md flex flex-col gap-gutter-lg">
          {familyMembers.length === 0 ? (
            <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-lg text-center flex flex-col items-center gap-gutter-md">
              <span
                className="material-symbols-outlined text-[40px] text-light-primary"
                aria-hidden="true"
              >
                group_add
              </span>
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  Add a Family Member First
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Add your parent, partner, or child so you can schedule personalized voice calls for
                  them.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('family')}
                className="w-full min-h-14 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                Go to Family Members
              </button>
            </div>
          ) : (
            <form onSubmit={handleSave} className="flex flex-col gap-gutter-lg">
              {/* 1. Family Member Selection */}
              <section className="flex flex-col gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface">
                  Select Family Member
                </span>
                <div className="grid grid-cols-2 gap-gutter-sm">
                  {familyMembers.map((member) => {
                    const selected = member.id === selectedMember?.id;
                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => handleSelectMember(member.id)}
                        className={`min-h-[56px] p-gutter-sm rounded-md flex items-center gap-gutter-sm text-left transition-colors ${
                          selected
                            ? 'bg-light-secondary-container border-2 border-light-primary'
                            : 'bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary/50'
                        }`}
                      >
                        <Avatar
                          src={member.avatarUrl}
                          name={member.name}
                          className="w-10 h-10 rounded-full"
                        />
                        <div className="min-w-0">
                          <p
                            className={`font-title text-title-md truncate ${
                              selected
                                ? 'text-light-on-secondary-container'
                                : 'text-light-on-surface'
                            }`}
                          >
                            {member.shortName}
                          </p>
                          <p
                            className={`font-body text-label-sm truncate ${
                              selected
                                ? 'text-light-on-secondary-container/80'
                                : 'text-light-on-surface-variant'
                            }`}
                          >
                            {member.relationship}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 2. Registered Mobile Number & Title & Spoken Message */}
              <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-md flex flex-col gap-gutter-md">
                <label className="w-full flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">
                    Registered Mobile Number
                  </span>
                  <div className="relative flex items-center">
                    <span
                      className="material-symbols-outlined absolute left-4 text-light-primary text-[22px]"
                      aria-hidden="true"
                    >
                      call
                    </span>
                    <input
                      type="tel"
                      inputMode="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full min-h-[52px] pl-12 pr-gutter-md rounded-md bg-light-surface border border-light-outline-variant text-light-on-surface font-mono text-mono-md tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                    />
                  </div>
                  {phone.trim().length >= 7 && (
                    <span
                      className={`inline-flex items-center gap-1 font-label text-label-sm ${
                        isPhoneRegistered(phone) ? 'text-success' : 'text-warning'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        {isPhoneRegistered(phone) ? 'check_circle' : 'warning'}
                      </span>
                      <span>
                        {isPhoneRegistered(phone)
                          ? 'Registered on CareConnect — will sync & ring their screen'
                          : 'No CareConnect account signed in with this number yet'}
                      </span>
                    </span>
                  )}
                </label>

                <label className="w-full flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">
                    Reminder Title
                  </span>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Morning Medicine"
                    className="w-full min-h-[52px] px-gutter-md rounded-md bg-light-surface border border-light-outline-variant text-light-on-surface font-body text-body-lg focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                  />
                </label>

                <label className="w-full flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-label text-label-md text-light-on-surface">
                      Spoken Message ({language === 'ta' ? 'English Subtitle' : 'English'})
                    </span>
                    <button
                      type="button"
                      onClick={handlePreviewVoice}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-secondary-container text-light-primary font-label text-label-sm hover:bg-light-surface-variant"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        {voicePreviewing ? 'stop_circle' : 'volume_up'}
                      </span>
                      <span>{voicePreviewing ? 'Stop' : 'Preview Voice'}</span>
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={messageEn}
                    onChange={(e) => setMessageEn(e.target.value)}
                    placeholder="Write what CareConnect should say on the call..."
                    className="w-full p-gutter-md rounded-md bg-light-surface border border-light-outline-variant text-light-on-surface font-body text-body-lg focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                  />
                </label>

                {language !== 'en' && (
                  <label className="w-full flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-label text-label-md text-light-primary">
                        {getLanguageOption(language).label} Spoken Message (
                        {getLanguageOption(language).nativeLabel})
                      </span>
                      <button
                        type="button"
                        disabled={translating}
                        onClick={() => void handleTranslateWithGroq()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-secondary-container text-light-primary font-label text-label-sm hover:bg-light-surface-variant disabled:opacity-60"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          auto_awesome
                        </span>
                        <span>{translating ? 'Translating...' : 'AI Translate'}</span>
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={messageTa}
                      onChange={(e) => setMessageTa(e.target.value)}
                      placeholder={`Write message in ${getLanguageOption(language).label}...`}
                      className="w-full p-gutter-md rounded-md bg-light-surface border border-light-primary/50 text-light-on-surface font-body text-body-lg focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                    />
                  </label>
                )}
              </section>

              {/* 3. Category Selection (Built-in + Custom Tasks) */}
              <section className="flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-light-on-surface">Category</span>
                  <button
                    type="button"
                    onClick={() => setShowCustomInput((v) => !v)}
                    className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary hover:underline"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      {showCustomInput ? 'close' : 'add'}
                    </span>
                    <span>{showCustomInput ? 'Cancel' : 'Make Your Own'}</span>
                  </button>
                </div>

                {showCustomInput && (
                  <div className="rounded-lg bg-light-surface-container-lowest border border-light-primary/40 p-gutter-sm flex flex-col gap-gutter-sm">
                    <div className="flex items-center gap-gutter-xs">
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
                        className="flex-1 min-h-11 px-gutter-sm rounded-md bg-light-surface border border-light-outline-variant font-body text-body-md focus:border-light-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddCustomCategory()}
                        className="min-h-11 px-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-label-sm"
                      >
                        Add
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {['Eat Food', 'Do the Work', 'Take Rest', 'Doctor Visit'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleAddCustomCategory(preset)}
                          className="px-2.5 py-1 rounded-full bg-light-secondary-container text-light-primary font-label text-label-sm hover:bg-light-surface-variant"
                        >
                          + {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-gutter-sm">
                  {(Object.keys(CATEGORY_META) as BuiltInCategory[]).map((catKey) => {
                    const meta = CATEGORY_META[catKey];
                    const active = category === catKey;
                    return (
                      <button
                        key={catKey}
                        type="button"
                        onClick={() => handleSelectCategory(catKey)}
                        className={`min-h-[52px] px-gutter-sm rounded-md flex items-center gap-gutter-sm font-label text-label-md transition-colors ${
                          active
                            ? 'bg-light-secondary-container border-2 border-light-primary text-light-on-secondary-container'
                            : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:border-light-primary/50'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                          {meta.icon}
                        </span>
                        <span className="truncate">{meta.label}</span>
                      </button>
                    );
                  })}

                  {customCategories.map((customName) => {
                    const meta = getCategoryMeta(customName);
                    const active = category === customName;
                    return (
                      <div
                        key={customName}
                        className={`min-h-[52px] pl-gutter-sm pr-1 rounded-md flex items-center justify-between gap-1 font-label text-label-md transition-colors ${
                          active
                            ? 'bg-light-secondary-container border-2 border-light-primary text-light-on-secondary-container'
                            : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:border-light-primary/50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectCategory(customName)}
                          className="flex items-center gap-gutter-sm min-w-0 flex-1 text-left py-2"
                        >
                          <span
                            className="material-symbols-outlined text-[22px] shrink-0"
                            aria-hidden="true"
                          >
                            {meta.icon}
                          </span>
                          <span className="truncate">{meta.label}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomCategory(customName)}
                          aria-label={`Delete ${customName} category`}
                          className="w-7 h-7 rounded-full flex items-center justify-center opacity-60 hover:opacity-100 shrink-0"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            close
                          </span>
                        </button>
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setShowCustomInput(true)}
                    className="min-h-[52px] px-gutter-sm rounded-md border border-dashed border-light-primary/60 bg-light-surface text-light-primary flex items-center gap-gutter-sm font-label text-label-md hover:bg-light-secondary-container/40"
                  >
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                      add_circle
                    </span>
                    <span>Own Task</span>
                  </button>
                </div>
              </section>

              {/* 4. Date, Time, Repeat Frequency & Language */}
              <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-md flex flex-col gap-gutter-md">
                <div className="grid grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">Date</span>
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full min-h-12 px-gutter-sm rounded-md bg-light-surface border border-light-outline-variant text-light-on-surface font-mono text-mono-md tabular-nums focus:border-light-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-md text-light-on-surface">Time</span>
                      <button
                        type="button"
                        onClick={handleSetOneMinuteFromNow}
                        className="font-label text-label-sm text-light-primary hover:underline"
                      >
                        +1 min
                      </button>
                    </div>
                    <input
                      type="time"
                      required
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      className="w-full min-h-12 px-gutter-sm rounded-md bg-light-surface border border-light-outline-variant text-light-on-surface font-mono text-mono-md tabular-nums focus:border-light-primary focus:outline-none"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">
                    Repeat Frequency
                  </span>
                  <select
                    value={repeat}
                    onChange={(e) => setRepeat(e.target.value as RepeatFrequency)}
                    className="w-full min-h-[52px] px-gutter-md rounded-md bg-light-surface border border-light-outline-variant text-light-on-surface font-body text-body-lg focus:border-light-primary focus:outline-none"
                  >
                    <option value="daily">Daily</option>
                    <option value="once">Once</option>
                    <option value="weekdays">Weekdays (Mon – Fri)</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </label>

                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">
                    Voice Call Language
                  </span>
                  <LanguageSelector value={language} onChange={handleSelectLanguage} />
                </div>
              </section>

              {saveError && (
                <div
                  role="alert"
                  className="rounded-md bg-light-error-container text-light-on-error-container p-gutter-md font-label text-label-sm"
                >
                  {saveError}
                </div>
              )}

              {/* Save Toast Feedback */}
              {savedReminder && (
                <div
                  role="status"
                  className="rounded-md bg-success-container text-on-success-container p-gutter-md flex items-center justify-between gap-gutter-sm"
                >
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <span
                      className="material-symbols-outlined text-[22px] shrink-0"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-label text-label-md truncate">
                      Saved to Supabase!
                    </span>
                  </div>
                  <div className="flex items-center gap-gutter-sm shrink-0">
                    <button
                      type="button"
                      onClick={() => void ringReceiverNow(savedReminder)}
                      className="font-label text-label-sm px-2.5 py-1 rounded-full bg-on-success-container text-success-container"
                    >
                      Ring Receiver
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('reminders')}
                      className="font-label text-label-md underline"
                    >
                      View
                    </button>
                  </div>
                </div>
              )}

              {/* Prominent Save Reminder Button */}
              <button
                type="submit"
                disabled={saving}
                className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[56px] px-gutter-lg rounded-md bg-light-primary text-light-on-primary shadow-md hover:bg-light-primary-container active:scale-[0.98] transition-transform duration-state-change ease-state-change disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  alarm_add
                </span>
                <span className="font-label text-label-lg">
                  {saving
                    ? 'Saving...'
                    : existingReminder
                      ? 'Update Reminder'
                      : 'Save Reminder'}
                </span>
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
};
