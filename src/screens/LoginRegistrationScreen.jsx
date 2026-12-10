import React, { useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { CareLogo } from '../components/CareLogo';
import { SupabaseConnectCard } from '../components/SupabaseConnectCard';
import { useCareConnect } from '../context/CareConnectContext';
import { validatePinFormat } from '../utils/security';

export const LoginRegistrationScreen = () => {
  const {
    user,
    supabaseReady,
    peekAccountByPhone,
    completeSignIn,
    saveUserProfile,
    navigate,
  } = useCareConnect();

  const urlParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const invitedPhone = urlParams?.get('phone') || '';
  const invitedFrom = urlParams?.get('from') || '';

  const [step, setStep] = useState(() => (user.id ? 'profile' : 'login'));
  const [subStage, setSubStage] = useState('phone');
  const [pendingUser, setPendingUser] = useState(null);

  const [phone, setPhone] = useState(user.phone || invitedPhone || '');
  const [pinDigits, setPinDigits] = useState(['', '', '', '']);
  const [setupPin, setSetupPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [fullName, setFullName] = useState(user.name || '');
  const [role, setRole] = useState(user.role || 'caregiver');
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || '');

  const pinRefs = useRef([]);
  const fileInputRef = useRef(null);

  const handlePinDigitChange = (idx, val) => {
    const digit = val.replace(/\D/g, '').slice(-1);
    const next = [...pinDigits];
    next[idx] = digit;
    setPinDigits(next);
    if (digit && idx < 3) {
      pinRefs.current[idx + 1]?.focus();
    }
  };

  const handlePinKeyDown = (idx, e) => {
    if (e.key === 'Backspace' && !pinDigits[idx] && idx > 0) {
      pinRefs.current[idx - 1]?.focus();
    }
  };

  const handleCheckPhone = async () => {
    if (!supabaseReady) {
      setAuthError('Please connect your Supabase database above before continuing.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 7) {
      setAuthError('Please enter a valid mobile number.');
      return;
    }

    setSubmitting(true);
    setAuthError(null);
    try {
      const existing = await peekAccountByPhone(phone);
      if (!existing) {
        setPendingUser(null);
        setStep('profile');
        return;
      }

      setPendingUser(existing);
      const statusRes = await fetch(
        `/api/auth/pin-status?phone=${encodeURIComponent(existing.phone)}`,
      ).catch(() => null);
      const statusData = statusRes?.ok
        ? await statusRes.json().catch(() => ({}))
        : { hasPin: false };

      setPinDigits(['', '', '', '']);
      setSubStage(statusData.hasPin ? 'enter-pin' : 'create-pin');
      window.setTimeout(() => pinRefs.current[0]?.focus(), 80);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Supabase.';
      if (msg.toLowerCase().includes('permission denied')) {
        setAuthError(
          'Supabase table permissions missing. Run supabase/schema.sql inside your Supabase SQL Editor.',
        );
      } else {
        setAuthError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOrCreateExistingPin = async () => {
    if (!pendingUser) return;
    const code = pinDigits.join('');
    if (!validatePinFormat(code)) {
      setAuthError('Please enter all 4 digits of your Family Security PIN.');
      return;
    }

    setSubmitting(true);
    setAuthError(null);
    try {
      if (subStage === 'create-pin') {
        const res = await fetch('/api/auth/set-pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: pendingUser.phone,
            pin: code,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          setAuthError(data.error || 'Could not save your Security PIN.');
          return;
        }
      } else {
        const res = await fetch('/api/auth/verify-pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: pendingUser.phone,
            pin: code,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          setAuthError(data.error || 'Incorrect 4-digit PIN.');
          return;
        }
      }

      await completeSignIn(pendingUser);
      navigate('home');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to verify Security PIN.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCompleteSetup = async (e) => {
    e.preventDefault();
    if (!supabaseReady) {
      setAuthError('Please connect your Supabase database first.');
      return;
    }
    if (!fullName.trim()) {
      setAuthError('Please enter your full name.');
      return;
    }
    if (!user.id && !validatePinFormat(setupPin)) {
      setAuthError('Create a 4-digit Family Security PIN (numbers 0-9 only).');
      return;
    }

    setSubmitting(true);
    setAuthError(null);
    try {
      const saved = await saveUserProfile({
        name: fullName.trim(),
        phone: phone.trim(),
        role,
        avatarUrl,
      });

      if (!user.id && validatePinFormat(setupPin)) {
        await fetch('/api/auth/set-pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: saved.phone,
            pin: setupPin.trim(),
            signedInOverride: true,
          }),
        }).catch(() => {});
      }

      navigate('home');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="cc-app-shell justify-between px-3 py-4">
      <header className="d-flex flex-column gap-3">
        <div className="d-flex align-items-center justify-content-between">
          <button
            type="button"
            onClick={() => navigate(user.id ? 'settings' : 'splash')}
            aria-label="Back"
            className="btn rounded-circle d-flex align-items-center justify-content-center"
            style={{ width: '48px', height: '48px', backgroundColor: 'var(--cc-surface-soft)' }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '24px' }} aria-hidden="true">
              arrow_back
            </span>
          </button>
          <div className="d-flex align-items-center gap-2">
            <CareLogo size={28} />
            <span className="fw-bold h5 mb-0" style={{ color: 'var(--cc-primary)' }}>
              CareConnect
            </span>
          </div>
          <div style={{ width: '48px' }} aria-hidden="true" />
        </div>

        <div className="cc-tab-bar row g-1 m-0" role="tablist" aria-label="Onboarding Steps">
          <div className="col-6 p-0 pe-1">
            <button
              type="button"
              role="tab"
              aria-selected={step === 'login'}
              onClick={() => setStep('login')}
              className={`cc-tab-btn w-100 ${step === 'login' ? 'active' : ''}`}
            >
              1. Mobile &amp; PIN
            </button>
          </div>
          <div className="col-6 p-0 ps-1">
            <button
              type="button"
              role="tab"
              aria-selected={step === 'profile'}
              onClick={() => setStep('profile')}
              className={`cc-tab-btn w-100 ${step === 'profile' ? 'active' : ''}`}
            >
              2. Profile Setup
            </button>
          </div>
        </div>
      </header>

      <main className="flex-grow-1 d-flex flex-column justify-content-center gap-3 py-4">
        {!supabaseReady && <SupabaseConnectCard />}

        {authError && (
          <div role="alert" className="cc-alert-danger p-3 small fw-semibold">
            {authError}
          </div>
        )}

        {step === 'login' ? (
          <section className="d-flex flex-column gap-3">
            <div>
              <h1 className="h3 fw-bold mb-1">
                {subStage === 'phone'
                  ? 'Welcome to CareConnect'
                  : subStage === 'enter-pin'
                    ? `Welcome back, ${pendingUser?.name || 'Friend'}`
                    : `Protect Account, ${pendingUser?.name || 'Friend'}`}
              </h1>
              {invitedFrom ? (
                <p className="mb-0 fw-semibold" style={{ color: 'var(--cc-primary)' }}>
                  <strong>{invitedFrom}</strong> invited you to receive family voice reminders! Continue below to sign in securely.
                </p>
              ) : (
                <p className="text-secondary mb-0">
                  {subStage === 'phone'
                    ? 'Enter your mobile number to sign in or create your family care account.'
                    : subStage === 'enter-pin'
                      ? 'Enter your 4-digit Family Security PIN to unlock your reminders and calls.'
                      : 'Set a 4-digit Family Security PIN so only you can access this account.'}
                </p>
              )}
            </div>

            <div className="cc-card p-3 d-flex flex-column gap-3">
              <div>
                <div className="d-flex align-items-center justify-content-between mb-1">
                  <label htmlFor="cc-login-phone" className="form-label fw-bold small mb-0">
                    Mobile Number
                  </label>
                  {subStage !== 'phone' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSubStage('phone');
                        setPendingUser(null);
                        setPinDigits(['', '', '', '']);
                        setAuthError(null);
                      }}
                      className="btn btn-link btn-sm p-0 fw-bold text-decoration-none"
                    >
                      Change Number
                    </button>
                  )}
                </div>
                <div className="input-group">
                  <span className="input-group-text bg-white" style={{ borderRadius: '12px 0 0 12px' }}>
                    <span className="material-symbols-outlined" style={{ color: 'var(--cc-primary)', fontSize: '20px' }} aria-hidden="true">
                      call
                    </span>
                  </span>
                  <input
                    id="cc-login-phone"
                    type="tel"
                    inputMode="tel"
                    disabled={subStage !== 'phone'}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98401 23456"
                    className="form-control cc-form-control cc-font-mono"
                    style={{ borderRadius: '0 12px 12px 0' }}
                  />
                </div>
              </div>

              {subStage !== 'phone' && (
                <div className="pt-2 border-top d-flex flex-column gap-2">
                  <div className="d-flex align-items-center justify-content-between">
                    <span className="fw-bold small">
                      {subStage === 'enter-pin'
                        ? 'Enter 4-Digit Security PIN'
                        : 'Create 4-Digit Security PIN'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPin((prev) => !prev)}
                      className="btn btn-link btn-sm p-0 fw-bold text-decoration-none"
                    >
                      {showPin ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  <div className="row g-2">
                    {pinDigits.map((digit, idx) => (
                      <div key={idx} className="col-3">
                        <input
                          ref={(el) => {
                            pinRefs.current[idx] = el;
                          }}
                          type={showPin ? 'text' : 'password'}
                          inputMode="numeric"
                          maxLength={1}
                          value={digit}
                          onChange={(e) => handlePinDigitChange(idx, e.target.value)}
                          onKeyDown={(e) => handlePinKeyDown(idx, e)}
                          aria-label={`Security PIN digit ${idx + 1}`}
                          className="form-control cc-form-control text-center cc-font-mono fs-4 fw-bold border-primary"
                          style={{ minHeight: '56px' }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {subStage === 'phone' ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleCheckPhone()}
                className="btn cc-btn-primary w-100 d-inline-flex align-items-center justify-content-center gap-2"
                style={{ minHeight: '56px' }}
              >
                <span>{submitting ? 'Checking Account...' : 'Continue'}</span>
                <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleVerifyOrCreateExistingPin()}
                className="btn cc-btn-primary w-100 d-inline-flex align-items-center justify-content-center gap-2"
                style={{ minHeight: '56px' }}
              >
                <span>
                  {submitting
                    ? 'Verifying PIN...'
                    : subStage === 'create-pin'
                      ? 'Save PIN & Sign In'
                      : 'Unlock Account'}
                </span>
                <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                  lock_open
                </span>
              </button>
            )}
          </section>
        ) : (
          <form onSubmit={handleCompleteSetup} className="d-flex flex-column gap-3">
            <div>
              <h1 className="h3 fw-bold mb-1">Complete Your Profile</h1>
              <p className="text-secondary mb-0">
                Your name and photo appear when your family receives a voice reminder call.
              </p>
            </div>

            <div className="cc-card p-3 d-flex flex-column gap-3">
              <div className="d-flex align-items-center gap-3">
                <div className="position-relative flex-shrink-0">
                  <Avatar
                    src={avatarUrl}
                    name={fullName || 'You'}
                    size={80}
                    style={{ border: '2px solid rgba(0,77,176,0.3)' }}
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="d-none"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Change profile photo"
                    className="btn cc-btn-primary position-absolute bottom-0 end-0 rounded-circle p-0 d-flex align-items-center justify-content-center shadow-sm"
                    style={{ width: '32px', height: '32px' }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                      photo_camera
                    </span>
                  </button>
                </div>
                <div>
                  <div className="fw-bold">Profile Photo</div>
                  <div className="small text-secondary">Helps elders recognize your call right away.</div>
                </div>
              </div>

              <div>
                <label htmlFor="cc-setup-name" className="form-label fw-bold small mb-1">
                  Your Full Name
                </label>
                <input
                  id="cc-setup-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your name"
                  className="form-control cc-form-control"
                />
              </div>

              {!user.id && (
                <div>
                  <div className="d-flex align-items-center justify-content-between mb-1">
                    <label htmlFor="cc-setup-pin" className="form-label fw-bold small mb-0">
                      4-Digit Family Security PIN
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowPin((prev) => !prev)}
                      className="btn btn-link btn-sm p-0 fw-bold text-decoration-none"
                    >
                      {showPin ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  <input
                    id="cc-setup-pin"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={setupPin}
                    onChange={(e) => setSetupPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="e.g. 2468"
                    className="form-control cc-form-control cc-font-mono fs-5"
                    style={{ letterSpacing: '0.3em' }}
                  />
                </div>
              )}

              <div>
                <span className="form-label fw-bold small d-block mb-1">
                  How will you use CareConnect?
                </span>
                <div className="row g-2">
                  <div className="col-6">
                    <button
                      type="button"
                      onClick={() => setRole('caregiver')}
                      className={`btn w-100 d-flex align-items-center justify-content-center gap-1 cc-choice-tile ${
                        role === 'caregiver' ? 'active' : ''
                      }`}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
                        volunteer_activism
                      </span>
                      <span>Caregiver</span>
                    </button>
                  </div>
                  <div className="col-6">
                    <button
                      type="button"
                      onClick={() => setRole('receiver')}
                      className={`btn w-100 d-flex align-items-center justify-content-center gap-1 cc-choice-tile ${
                        role === 'receiver' ? 'active' : ''
                      }`}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '20px' }} aria-hidden="true">
                        elderly
                      </span>
                      <span>Receiver</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn cc-btn-primary w-100 d-inline-flex align-items-center justify-content-center gap-2"
              style={{ minHeight: '56px' }}
            >
              <span>{submitting ? 'Creating Account...' : 'Complete Setup'}</span>
              <span className="material-symbols-outlined" style={{ fontSize: '22px' }} aria-hidden="true">
                check_circle
              </span>
            </button>
          </form>
        )}
      </main>

      <footer className="text-center pt-2">
        <p className="small text-secondary mb-0">
          Your mobile number and encrypted PIN protect your family care account.
        </p>
      </footer>
    </div>
  );
};
