import React, { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { BottomNav } from '../components/BottomNav';
import { LanguageSelector } from '../components/LanguageSelector';
import { useCareConnect } from '../context/CareConnectContext';
import { getLanguageOption } from '../data/categories';

export const FamilyMembersScreen = () => {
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
  const [editingMemberId, setEditingMemberId] = useState(null);
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('ta');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const [inviteMember, setInviteMember] = useState(null);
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

  const openEditModal = (member) => {
    setEditingMemberId(member.id);
    setName(member.name);
    setRelationship(member.relationship);
    setPhone(member.phone);
    setPreferredLanguage(member.preferredLanguage);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handlePickFromContacts = async () => {
    if (!navigator.contacts?.select) {
      setErrorMsg(
        'Phone contact picker works on Android Chrome / mobile PWA. Enter the name and number below.',
      );
      return;
    }
    try {
      const picked = await navigator.contacts.select(['name', 'tel'], { multiple: false });
      const first = picked?.[0];
      if (!first) return;
      if (first.name?.[0]) setName(first.name[0]);
      if (first.tel?.[0]) setPhone(first.tel[0]);
      setErrorMsg(null);
    } catch {
      setErrorMsg('Could not access phone contacts.');
    }
  };

  const handleSave = async (e) => {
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
      let saved;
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

  const buildInviteUrl = (member) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const params = new URLSearchParams({
      invite: '1',
      phone: member.phone,
      from: user.name || 'Family',
    });
    return `${origin}/?${params.toString()}`;
  };

  const buildInviteMessage = (member) => {
    const url = buildInviteUrl(member);
    return `Hi ${member.name}! ${user.name || 'I'} invited you to CareConnect for personalized family voice call reminders. Open this link and sign in with your mobile number (${member.phone}): ${url}`;
  };

  const handleCopyInvite = async (member) => {
    try {
      await navigator.clipboard.writeText(buildInviteMessage(member));
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2500);
    } catch {
      setCopiedInvite(false);
    }
  };

  const handleSystemShare = async (member) => {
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

  const handleWhatsAppInvite = (member) => {
    const digits = member.phone.replace(/\D/g, '');
    const target = digits.length === 10 ? `91${digits}` : digits;
    const text = encodeURIComponent(buildInviteMessage(member));
    window.open(`https://wa.me/${target}?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="cc-app-shell cc-app-shell-padded">
      <header className="px-3 pt-4 pb-3 d-flex align-items-center justify-content-between gap-2">
        <div>
          <h1 className="h3 fw-bold mb-0">Family Members</h1>
          <p className="small text-secondary mb-0">
            {familyMembers.length} {familyMembers.length === 1 ? 'loved one' : 'loved ones'} connected
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="btn cc-btn-primary d-inline-flex align-items-center gap-1 px-3"
          style={{ minHeight: '46px' }}
        >
          <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
            person_add
          </span>
          <span>Add</span>
        </button>
      </header>

      <main className="px-3 d-flex flex-column gap-3">
        {familyMembers.length === 0 ? (
          <div className="cc-card p-4 text-center d-flex flex-column align-items-center gap-2">
            <span className="material-symbols-outlined" style={{ fontSize: '40px', color: 'var(--cc-primary)' }} aria-hidden="true">
              group_add
            </span>
            <h2 className="h5 fw-bold mb-0">No family members yet</h2>
            <p className="small text-secondary mb-0">
              Add your loved ones from your contacts or mobile number, then send them a CareConnect invite link.
            </p>
          </div>
        ) : (
          <div className="d-flex flex-column gap-2">
            {familyMembers.map((member) => {
              const registered = isPhoneRegistered(member.phone);
              const langLabel = getLanguageOption(member.preferredLanguage).shortLabel;

              return (
                <article key={member.id} className="cc-card p-3 d-flex flex-column gap-2">
                  <div className="d-flex align-items-center gap-3 min-w-0">
                    <div className="position-relative flex-shrink-0">
                      <Avatar src={member.avatarUrl} name={member.name} size={56} />
                      <span
                        role="status"
                        aria-label={registered ? 'Registered on CareConnect' : 'Not registered yet'}
                        className="position-absolute bottom-0 end-0 rounded-circle"
                        style={{
                          width: '14px',
                          height: '14px',
                          backgroundColor: registered ? 'var(--cc-success)' : 'var(--cc-warning)',
                          border: '2px solid #fff',
                        }}
                      />
                    </div>
                    <div className="min-w-0 flex-grow-1">
                      <div className="d-flex align-items-center gap-1 flex-wrap">
                        <h2 className="h6 fw-bold mb-0 text-truncate">{member.name}</h2>
                        <span className="badge rounded-pill cc-badge-info">{member.relationship}</span>
                      </div>
                      <p className="cc-font-mono small text-secondary mb-1">{member.phone}</p>
                      <span
                        className="d-inline-flex align-items-center gap-1 small fw-bold"
                        style={{ color: registered ? 'var(--cc-success)' : 'var(--cc-warning)' }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '15px' }} aria-hidden="true">
                          {registered ? 'check_circle' : 'schedule'}
                        </span>
                        <span>
                          {registered ? 'App Ready' : 'Not Signed In Yet'} • {langLabel}
                        </span>
                      </span>
                    </div>
                  </div>

                  <footer className="row g-1 pt-2 border-top">
                    <div className="col-3">
                      <button
                        type="button"
                        onClick={() => {
                          setCopiedInvite(false);
                          setInviteMember(member);
                        }}
                        className="btn cc-btn-soft btn-sm w-100 d-flex align-items-center justify-content-center gap-1"
                        style={{ minHeight: '40px' }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '15px' }} aria-hidden="true">
                          share
                        </span>
                        <span>Invite</span>
                      </button>
                    </div>
                    <div className="col-3">
                      <button
                        type="button"
                        onClick={() => navigate('set-reminder', { memberId: member.id })}
                        className="btn btn-light btn-sm w-100 fw-bold d-flex align-items-center justify-content-center gap-1"
                        style={{ minHeight: '40px', color: 'var(--cc-primary)' }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '15px' }} aria-hidden="true">
                          add_alarm
                        </span>
                        <span>Remind</span>
                      </button>
                    </div>
                    <div className="col-3">
                      <button
                        type="button"
                        onClick={() => openEditModal(member)}
                        className="btn btn-light btn-sm w-100 fw-bold d-flex align-items-center justify-content-center gap-1"
                        style={{ minHeight: '40px' }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '15px' }} aria-hidden="true">
                          edit
                        </span>
                        <span>Edit</span>
                      </button>
                    </div>
                    <div className="col-3">
                      <button
                        type="button"
                        onClick={() => void deleteFamilyMember(member.id)}
                        aria-label={`Remove ${member.name}`}
                        className="btn btn-sm w-100 fw-bold d-flex align-items-center justify-content-center gap-1 cc-badge-danger border-0"
                        style={{ minHeight: '40px' }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '15px' }} aria-hidden="true">
                          delete
                        </span>
                        <span>Del</span>
                      </button>
                    </div>
                  </footer>
                </article>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={openAddModal}
          className="btn cc-btn-soft w-100 d-flex align-items-center justify-content-center gap-2"
          style={{ minHeight: '54px' }}
        >
          <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
            person_add
          </span>
          <span>Add Family Member</span>
        </button>
      </main>

      {modalOpen && (
        <div className="cc-modal-backdrop">
          <form onSubmit={handleSave} className="cc-modal-sheet d-flex flex-column gap-3">
            <div className="d-flex align-items-center justify-content-between">
              <h2 className="h5 fw-bold mb-0">
                {editingMemberId ? 'Edit Family Member' : 'Add Family Member'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="btn rounded-circle d-flex align-items-center justify-content-center"
                style={{ width: '40px', height: '40px', backgroundColor: 'var(--cc-surface-soft)' }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handlePickFromContacts()}
              className="btn cc-btn-soft w-100 d-flex align-items-center justify-content-center gap-1"
              style={{ minHeight: '44px' }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
                contacts
              </span>
              <span>Pick from Phone Contacts</span>
            </button>

            {errorMsg && (
              <p role="alert" className="cc-alert-danger p-2 small fw-semibold mb-0">
                {errorMsg}
              </p>
            )}

            <div>
              <label htmlFor="cc-member-name" className="form-label small fw-bold mb-1">
                Full Name
              </label>
              <input
                id="cc-member-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Amma, Appa, Partner"
                className="form-control cc-form-control"
              />
            </div>

            <div>
              <label htmlFor="cc-member-rel" className="form-label small fw-bold mb-1">
                Relationship
              </label>
              <input
                id="cc-member-rel"
                type="text"
                required
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                placeholder="e.g., Mother, Partner, Daughter"
                className="form-control cc-form-control"
              />
            </div>

            <div>
              <label htmlFor="cc-member-phone" className="form-label small fw-bold mb-1">
                Mobile Number (must match their CareConnect login)
              </label>
              <input
                id="cc-member-phone"
                type="tel"
                inputMode="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98401 00000"
                className="form-control cc-form-control cc-font-mono"
              />
            </div>

            <div>
              <span className="form-label small fw-bold d-block mb-1">Preferred Voice Language</span>
              <LanguageSelector compact value={preferredLanguage} onChange={setPreferredLanguage} />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="btn cc-btn-primary w-100"
              style={{ minHeight: '52px' }}
            >
              {saving ? 'Saving...' : editingMemberId ? 'Update Family Member' : 'Save & Invite'}
            </button>
          </form>
        </div>
      )}

      {inviteMember && (
        <div className="cc-modal-backdrop">
          <div className="cc-modal-sheet d-flex flex-column gap-3">
            <div className="d-flex align-items-center justify-content-between">
              <h2 className="h5 fw-bold mb-0">Invite {inviteMember.name}</h2>
              <button
                type="button"
                onClick={() => setInviteMember(null)}
                aria-label="Close invite modal"
                className="btn rounded-circle d-flex align-items-center justify-content-center"
                style={{ width: '40px', height: '40px', backgroundColor: 'var(--cc-surface-soft)' }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <p className="small text-secondary mb-0">
              Send this CareConnect link to <strong>{inviteMember.phone}</strong>. When they open it, their mobile number will be pre-filled for 1-tap sign in.
            </p>

            <div className="cc-card-soft p-2 cc-font-mono small text-break">
              {buildInviteUrl(inviteMember)}
            </div>

            <div className="d-flex flex-column gap-2">
              <button
                type="button"
                onClick={() => handleWhatsAppInvite(inviteMember)}
                className="btn btn-success w-100 fw-bold d-flex align-items-center justify-content-center gap-1"
                style={{ minHeight: '46px' }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
                  chat
                </span>
                <span>Send via WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyInvite(inviteMember)}
                className="btn cc-btn-soft w-100 d-flex align-items-center justify-content-center gap-1"
                style={{ minHeight: '46px' }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
                  {copiedInvite ? 'check' : 'content_copy'}
                </span>
                <span>{copiedInvite ? 'Invite Link Copied!' : 'Copy Invite Message'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSystemShare(inviteMember)}
                className="btn cc-btn-primary w-100 d-flex align-items-center justify-content-center gap-1"
                style={{ minHeight: '46px' }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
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
  );
};
