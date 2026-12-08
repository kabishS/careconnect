import React, { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { BottomNav } from '../components/BottomNav';
import { LanguageSelector } from '../components/LanguageSelector';
import { useCareConnect } from '../context/CareConnectContext';
import { getLanguageOption } from '../data/categories';
import { FamilyMember, VoiceLanguage } from '../types';

interface ContactsManagerLike {
  select: (
    properties: string[],
    options?: { multiple?: boolean },
  ) => Promise<Array<{ name?: string[]; tel?: string[] }>>;
}

export const FamilyMembersScreen: React.FC = () => {
  const {
    user,
    familyMembers,
    isPhoneRegistered,
    addFamilyMember,
    editFamilyMember,
    deleteFamilyMember,
    navigate,
  } = useCareConnect();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<VoiceLanguage>('ta');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [inviteMember, setInviteMember] = useState<FamilyMember | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const openAddModal = () => {
    setEditingMemberId(null);
    setName('');
    setRelationship('');
    setPhone('');
    setPreferredLanguage('ta');
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (member: FamilyMember) => {
    setEditingMemberId(member.id);
    setName(member.name);
    setRelationship(member.relationship);
    setPhone(member.phone);
    setPreferredLanguage(member.preferredLanguage);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handlePickFromContacts = async () => {
    const nav = navigator as Navigator & { contacts?: ContactsManagerLike };
    if (!nav.contacts?.select) {
      setErrorMsg(
        'Phone contact picker works on Android Chrome / mobile PWA. Enter the name and number below.',
      );
      return;
    }
    try {
      const picked = await nav.contacts.select(['name', 'tel'], { multiple: false });
      const first = picked?.[0];
      if (!first) return;
      if (first.name?.[0]) setName(first.name[0]);
      if (first.tel?.[0]) setPhone(first.tel[0]);
      setErrorMsg(null);
    } catch {
      setErrorMsg('Could not access phone contacts.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const payload = {
        name,
        relationship: relationship || 'Family',
        phone,
        preferredLanguage,
      };
      let saved: FamilyMember;
      if (editingMemberId) {
        saved = await editFamilyMember(editingMemberId, payload);
      } else {
        saved = await addFamilyMember(payload);
      }
      setModalOpen(false);
      if (!isPhoneRegistered(saved.phone)) {
        setCopiedInvite(false);
        setInviteMember(saved);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save family member.');
    } finally {
      setSaving(false);
    }
  };

  const buildInviteUrl = (member: FamilyMember) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const params = new URLSearchParams({
      invite: '1',
      phone: member.phone,
      from: user.name || 'Family',
    });
    return `${origin}/?${params.toString()}`;
  };

  const buildInviteMessage = (member: FamilyMember) => {
    const url = buildInviteUrl(member);
    return `Hi ${member.name}! ${user.name || 'I'} invited you to CareConnect for personalized family voice call reminders. Open this link and sign in with your mobile number (${member.phone}): ${url}`;
  };

  const handleCopyInvite = async (member: FamilyMember) => {
    try {
      await navigator.clipboard.writeText(buildInviteMessage(member));
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2500);
    } catch {
      setCopiedInvite(false);
    }
  };

  const handleSystemShare = async (member: FamilyMember) => {
    if (!navigator.share) {
      await handleCopyInvite(member);
      return;
    }
    try {
      await navigator.share({
        title: 'Join CareConnect Family Care',
        text: buildInviteMessage(member),
        url: buildInviteUrl(member),
      });
    } catch {
      // User cancelled share
    }
  };

  const handleWhatsAppInvite = (member: FamilyMember) => {
    const digits = member.phone.replace(/\D/g, '');
    const target = digits.length === 10 ? `91${digits}` : digits;
    const text = encodeURIComponent(buildInviteMessage(member));
    window.open(`https://wa.me/${target}?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body">
      <div className="min-h-screen w-full max-w-[390px] mx-auto flex flex-col pb-24">
        {/* Header */}
        <header className="px-page-margin pt-gutter-lg pb-gutter-md flex items-center justify-between gap-gutter-sm">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
              Family Members
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {familyMembers.length}{' '}
              {familyMembers.length === 1 ? 'loved one' : 'loved ones'} connected
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-gutter-xs min-h-[48px] px-gutter-md rounded-md bg-light-primary text-light-on-primary shadow-sm hover:bg-light-primary-container"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              person_add
            </span>
            <span className="font-label text-label-md">Add</span>
          </button>
        </header>

        <main className="px-page-margin flex flex-col gap-gutter-md">
          {familyMembers.length === 0 ? (
            <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
              <span
                className="material-symbols-outlined text-[40px] text-light-primary"
                aria-hidden="true"
              >
                group_add
              </span>
              <h2 className="font-title text-title-lg text-light-on-surface">
                No family members yet
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Add your loved ones from your contacts or mobile number, then send them a CareConnect
                invite link.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-gutter-sm">
              {familyMembers.map((member) => {
                const registered = isPhoneRegistered(member.phone);
                const langLabel = getLanguageOption(member.preferredLanguage).shortLabel;

                return (
                  <article
                    key={member.id}
                    className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-md flex flex-col gap-gutter-sm"
                  >
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <div className="flex items-center gap-gutter-md min-w-0">
                        <div className="relative shrink-0">
                          <Avatar
                            src={member.avatarUrl}
                            name={member.name}
                            className="w-14 h-14 rounded-full"
                          />
                          <span
                            role="status"
                            aria-label={
                              registered ? 'Registered on CareConnect' : 'Not registered yet'
                            }
                            className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full ring-2 ring-light-surface-container-lowest ${
                              registered ? 'bg-success' : 'bg-warning'
                            }`}
                          />
                        </div>
                        <div className="flex flex-col gap-gutter-xs min-w-0">
                          <div className="flex items-center gap-gutter-xs flex-wrap">
                            <h2 className="font-title text-title-lg text-light-on-surface truncate">
                              {member.name}
                            </h2>
                            <span className="px-gutter-sm py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
                              {member.relationship}
                            </span>
                          </div>
                          <p className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                            {member.phone}
                          </p>
                          <span
                            className={`inline-flex items-center gap-gutter-xs font-label text-label-sm ${
                              registered ? 'text-success' : 'text-warning'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              {registered ? 'check_circle' : 'schedule'}
                            </span>
                            <span>
                              {registered ? 'App Ready' : 'Not Signed In Yet'} • {langLabel}
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <footer className="grid grid-cols-4 gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant/50">
                      <button
                        type="button"
                        onClick={() => {
                          setCopiedInvite(false);
                          setInviteMember(member);
                        }}
                        className="min-h-10 rounded-DEFAULT bg-light-secondary-container text-light-primary font-label text-label-sm flex items-center justify-center gap-1 hover:bg-light-surface-variant"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          share
                        </span>
                        <span>Invite</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate('set-reminder', { memberId: member.id })}
                        className="min-h-10 rounded-DEFAULT bg-light-surface-container-low text-light-primary font-label text-label-sm flex items-center justify-center gap-1 hover:bg-light-secondary-container"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          add_alarm
                        </span>
                        <span>Remind</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditModal(member)}
                        className="min-h-10 rounded-DEFAULT bg-light-surface-container-low text-light-on-surface font-label text-label-sm flex items-center justify-center gap-1 hover:bg-light-surface-container"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          edit
                        </span>
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void deleteFamilyMember(member.id)}
                        aria-label={`Remove ${member.name}`}
                        className="min-h-10 rounded-DEFAULT bg-light-error-container/50 text-light-on-error-container font-label text-label-sm flex items-center justify-center gap-1 hover:bg-light-error-container"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          delete
                        </span>
                        <span>Remove</span>
                      </button>
                    </footer>
                  </article>
                );
              })}
            </div>
          )}

          {/* Full-width Add Family Member CTA */}
          <button
            type="button"
            onClick={openAddModal}
            className="w-full min-h-14 rounded-md bg-light-secondary-container text-light-on-secondary-container font-label text-label-lg flex items-center justify-center gap-gutter-sm hover:bg-light-surface-variant"
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              person_add
            </span>
            <span>Add Family Member</span>
          </button>
        </main>

        {/* Add / Edit Family Member Modal */}
        {modalOpen && (
          <div className="fixed inset-0 z-30 bg-light-scrim/50 flex items-end justify-center p-gutter-md">
            <form
              onSubmit={handleSave}
              className="w-full max-w-[390px] max-h-[90vh] overflow-y-auto rounded-xl bg-light-surface-container-lowest p-gutter-lg shadow-xl flex flex-col gap-gutter-md"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  {editingMemberId ? 'Edit Family Member' : 'Add Family Member'}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close modal"
                  className="w-10 h-10 rounded-full bg-light-surface-container-low text-light-on-surface flex items-center justify-center"
                >
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handlePickFromContacts()}
                className="w-full min-h-11 rounded-md bg-light-secondary-container text-light-primary font-label text-label-md flex items-center justify-center gap-gutter-xs hover:bg-light-surface-variant"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  contacts
                </span>
                <span>Pick from Phone Contacts</span>
              </button>

              {errorMsg && (
                <p
                  role="alert"
                  className="rounded-md bg-light-error-container text-light-on-error-container p-gutter-sm font-label text-label-sm"
                >
                  {errorMsg}
                </p>
              )}

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Full Name</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Amma, Appa, Partner"
                  className="w-full min-h-12 px-gutter-md rounded-md bg-light-surface border border-light-outline-variant font-body text-body-lg focus:border-light-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">
                  Relationship
                </span>
                <input
                  type="text"
                  required
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  placeholder="e.g., Mother, Partner, Daughter"
                  className="w-full min-h-12 px-gutter-md rounded-md bg-light-surface border border-light-outline-variant font-body text-body-lg focus:border-light-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">
                  Mobile Number (must match their CareConnect login)
                </span>
                <input
                  type="tel"
                  inputMode="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98401 00000"
                  className="w-full min-h-12 px-gutter-md rounded-md bg-light-surface border border-light-outline-variant font-mono text-mono-md focus:border-light-primary focus:outline-none"
                />
              </label>

              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">
                  Preferred Voice Language
                </span>
                <LanguageSelector
                  compact
                  value={preferredLanguage}
                  onChange={setPreferredLanguage}
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-14 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-60"
              >
                {saving
                  ? 'Saving...'
                  : editingMemberId
                    ? 'Update Family Member'
                    : 'Save & Invite'}
              </button>
            </form>
          </div>
        )}

        {/* Contact Invite Share Modal */}
        {inviteMember && (
          <div className="fixed inset-0 z-30 bg-light-scrim/50 flex items-end justify-center p-gutter-md">
            <div className="w-full max-w-[390px] rounded-xl bg-light-surface-container-lowest p-gutter-lg shadow-xl flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  Invite {inviteMember.name}
                </h2>
                <button
                  type="button"
                  onClick={() => setInviteMember(null)}
                  aria-label="Close invite modal"
                  className="w-10 h-10 rounded-full bg-light-surface-container-low text-light-on-surface flex items-center justify-center"
                >
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>

              <p className="font-body text-body-md text-light-on-surface-variant">
                Send this CareConnect link to <strong>{inviteMember.phone}</strong>. When they open
                it, their mobile number will be pre-filled for 1-tap sign in.
              </p>

              <div className="rounded-md bg-light-surface-container-low p-gutter-sm font-mono text-label-sm text-light-on-surface break-all">
                {buildInviteUrl(inviteMember)}
              </div>

              <div className="flex flex-col gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => handleWhatsAppInvite(inviteMember)}
                  className="w-full min-h-12 rounded-md bg-success text-on-success font-label text-label-md flex items-center justify-center gap-gutter-xs"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    chat
                  </span>
                  <span>Send via WhatsApp</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyInvite(inviteMember)}
                  className="w-full min-h-12 rounded-md bg-light-secondary-container text-light-primary font-label text-label-md flex items-center justify-center gap-gutter-xs"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {copiedInvite ? 'check' : 'content_copy'}
                  </span>
                  <span>{copiedInvite ? 'Invite Link Copied!' : 'Copy Invite Message'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleSystemShare(inviteMember)}
                  className="w-full min-h-12 rounded-md bg-light-primary text-light-on-primary font-label text-label-md flex items-center justify-center gap-gutter-xs"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    share
                  </span>
                  <span>Share with Contacts / SMS</span>
                </button>
              </div>
            </div>
          </div>
        )}

        <BottomNav current="family" />
      </div>
    </div>
  );
};
