import React, { useEffect, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { CareLogo } from '../components/CareLogo';
import { SupabaseConnectCard } from '../components/SupabaseConnectCard';
import { useCareConnect } from '../context/CareConnectContext';
import { UserRole } from '../types';

export const LoginRegistrationScreen: React.FC = () => {
  const {
    user,
    supabaseReady,
    lookupAccountByPhone,
    saveUserProfile,
    navigate,
  } = useCareConnect();

  const urlParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const invitedPhone = urlParams?.get('phone') || '';
  const invitedFrom = urlParams?.get('from') || '';

  const [step, setStep] = useState<'login' | 'profile'>(() =>
    user.id ? 'profile' : 'login',
  );
  const [phone, setPhone] = useState(user.phone || invitedPhone || '');
  const [otp, setOtp] = useState<string[]>(['', '', '', '']);
  const [generatedOtp, setGeneratedOtp] = useState<string | null>(null);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [fullName, setFullName] = useState(user.name || '');
  const [role, setRole] = useState<UserRole>(user.role || 'caregiver');
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || '');

  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const t = window.setInterval(() => {
      setResendSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [resendSeconds]);

  const handleSendOtp = () => {
    if (phone.replace(/\D/g, '').length < 7) {
      setAuthError('Please enter a valid mobile number first.');
      return;
    }
    const code = String(Math.floor(1000 + Math.random() * 9000));
    setGeneratedOtp(code);
    setOtp(code.split(''));
    setResendSeconds(30);
    setAuthError(null);
  };

  const handleOtpChange = (idx: number, val: string) => {
    const digit = val.replace(/\D/g, '').slice(-1);
    const next = [...otp];
    next[idx] = digit;
    setOtp(next);
    if (digit && idx < 3) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[idx] && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
    }
  };

  const handleVerify = async () => {
    if (!supabaseReady) {
      setAuthError('Please connect your Supabase database above before continuing.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 7) {
      setAuthError('Please enter a valid mobile number.');
      return;
    }
    const code = otp.join('');
    if (code.length < 4) {
      const autoCode = String(Math.floor(1000 + Math.random() * 9000));
      setGeneratedOtp(autoCode);
      setOtp(autoCode.split(''));
    } else if (generatedOtp && code !== generatedOtp) {
      setAuthError(`OTP mismatch. Expected verification code ${generatedOtp}.`);
      return;
    }

    setSubmitting(true);
    setAuthError(null);
    try {
      const existing = await lookupAccountByPhone(phone);
      if (existing) {
        navigate('home');
      } else {
        setStep('profile');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Supabase.';
      if (msg.toLowerCase().includes('permission denied')) {
        setAuthError(
          'Supabase table permissions missing. Run the GRANT statements in supabase/schema.sql inside your Supabase SQL Editor.',
        );
      } else {
        setAuthError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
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

  const handleCompleteSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabaseReady) {
      setAuthError('Please connect your Supabase database first.');
      return;
    }
    if (!fullName.trim()) {
      setAuthError('Please enter your full name.');
      return;
    }
    setSubmitting(true);
    setAuthError(null);
    try {
      await saveUserProfile({
        name: fullName.trim(),
        phone: phone.trim(),
        role,
        avatarUrl,
      });
      navigate('home');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body">
      <div className="min-h-screen w-full max-w-[390px] mx-auto flex flex-col justify-between px-page-margin py-gutter-lg">
        {/* Top Brand & Step Indicator */}
        <header className="flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate(user.id ? 'settings' : 'splash')}
              aria-label="Back"
              className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="flex items-center gap-gutter-xs">
              <CareLogo size={28} />
              <span className="font-headline text-headline-sm text-light-primary">CareConnect</span>
            </div>
            <div className="w-12" aria-hidden="true" />
          </div>

          <div
            className="grid grid-cols-2 gap-gutter-sm p-gutter-xs rounded-md bg-light-surface-container-low"
            role="tablist"
            aria-label="Onboarding Steps"
          >
            <button
              type="button"
              role="tab"
              aria-selected={step === 'login'}
              onClick={() => setStep('login')}
              className={`min-h-[44px] rounded-DEFAULT font-label text-label-md transition-colors ${
                step === 'login'
                  ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              1. Mobile &amp; OTP
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={step === 'profile'}
              onClick={() => setStep('profile')}
              className={`min-h-[44px] rounded-DEFAULT font-label text-label-md transition-colors ${
                step === 'profile'
                  ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              2. Profile Setup
            </button>
          </div>
        </header>

        {/* Main Form Area */}
        <main className="flex-1 flex flex-col justify-center gap-gutter-md py-gutter-lg">
          {!supabaseReady && <SupabaseConnectCard />}

          {authError && (
            <div
              role="alert"
              className="rounded-md bg-light-error-container text-light-on-error-container p-gutter-sm font-label text-label-sm"
            >
              {authError}
            </div>
          )}

          {step === 'login' ? (
            <section className="flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs">
                <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
                  Welcome to CareConnect
                </h1>
                {invitedFrom ? (
                  <p className="font-body text-body-lg text-light-primary text-pretty">
                    <strong>{invitedFrom}</strong> invited you to receive family voice reminders!
                    Tap Verify &amp; Continue below.
                  </p>
                ) : (
                  <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
                    Enter your mobile number to sign in or create your family care account.
                  </p>
                )}
              </div>

              <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-md flex flex-col gap-gutter-md">
                <label className="w-full flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">
                    Mobile Number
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
                      placeholder="+91 98401 23456"
                      className="w-full min-h-14 pl-12 pr-gutter-md rounded-md bg-light-surface border border-light-outline-variant text-light-on-surface font-mono text-mono-md tabular-nums focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                    />
                  </div>
                </label>

                <div className="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant/40">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-md text-light-on-surface">
                      Enter 4-Digit OTP
                    </span>
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={resendSeconds > 0}
                      className={`font-label text-label-sm ${
                        resendSeconds > 0
                          ? 'text-light-on-surface-variant'
                          : 'text-light-primary hover:underline'
                      }`}
                    >
                      {resendSeconds > 0
                        ? `Resend OTP (0:${String(resendSeconds).padStart(2, '0')})`
                        : generatedOtp
                          ? 'Resend OTP'
                          : 'Send OTP'}
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-gutter-sm">
                    {otp.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleOtpChange(idx, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                        aria-label={`OTP digit ${idx + 1}`}
                        className="min-h-[56px] text-center rounded-md bg-light-surface border border-light-primary text-light-on-surface font-mono text-mono-lg tabular-nums focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                      />
                    ))}
                  </div>
                  <span className="font-body text-body-md text-light-on-surface-variant">
                    {generatedOtp ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 mt-1 rounded-md bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          info
                        </span>
                        <span>
                          In-app code (no SMS gateway): <strong>{generatedOtp}</strong> — tap Verify
                          &amp; Continue
                        </span>
                      </span>
                    ) : (
                      'Tap "Send OTP" (or Verify & Continue) to generate an in-app 4-digit code.'
                    )}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleVerify}
                className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[56px] px-gutter-lg rounded-md bg-light-primary text-light-on-primary shadow-sm hover:bg-light-primary-container active:scale-[0.98] transition-transform duration-state-change ease-state-change disabled:opacity-60"
              >
                <span className="font-label text-label-lg">
                  {submitting ? 'Checking Account...' : 'Verify & Continue'}
                </span>
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </section>
          ) : (
            <form onSubmit={handleCompleteSetup} className="flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs">
                <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
                  Complete Your Profile
                </h1>
                <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
                  Your name and photo appear when your family receives a voice reminder call.
                </p>
              </div>

              <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-md flex flex-col gap-gutter-md">
                <div className="flex items-center gap-gutter-md">
                  <div className="relative shrink-0">
                    <Avatar
                      src={avatarUrl}
                      name={fullName || 'You'}
                      className="w-20 h-20 rounded-full border-2 border-light-primary/30"
                    />
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Change profile photo"
                      className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shadow-sm hover:bg-light-primary-container"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        photo_camera
                      </span>
                    </button>
                  </div>
                  <div className="flex flex-col gap-gutter-xs">
                    <span className="font-title text-title-md text-light-on-surface">
                      Profile Photo
                    </span>
                    <span className="font-body text-body-md text-light-on-surface-variant">
                      Helps elders recognize your call right away.
                    </span>
                  </div>
                </div>

                <label className="w-full flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">
                    Your Full Name
                  </span>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full min-h-14 px-gutter-md rounded-md bg-light-surface border border-light-outline-variant text-light-on-surface font-body text-body-lg focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
                  />
                </label>

                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">
                    How will you use CareConnect?
                  </span>
                  <div className="grid grid-cols-2 gap-gutter-sm">
                    <button
                      type="button"
                      onClick={() => setRole('caregiver')}
                      className={`min-h-[48px] px-gutter-sm rounded-md font-label text-label-md flex items-center justify-center gap-gutter-xs transition-colors ${
                        role === 'caregiver'
                          ? 'bg-light-secondary-container border-2 border-light-primary text-light-on-secondary-container'
                          : 'bg-light-surface border border-light-outline-variant text-light-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        volunteer_activism
                      </span>
                      <span>Caregiver</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole('receiver')}
                      className={`min-h-[48px] px-gutter-sm rounded-md font-label text-label-md flex items-center justify-center gap-gutter-xs transition-colors ${
                        role === 'receiver'
                          ? 'bg-light-secondary-container border-2 border-light-primary text-light-on-secondary-container'
                          : 'bg-light-surface border border-light-outline-variant text-light-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        elderly
                      </span>
                      <span>Receiver</span>
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[56px] px-gutter-lg rounded-md bg-light-primary text-light-on-primary shadow-sm hover:bg-light-primary-container active:scale-[0.98] transition-transform duration-state-change ease-state-change disabled:opacity-60"
              >
                <span className="font-label text-label-lg">
                  {submitting ? 'Saving to Supabase...' : 'Complete Setup'}
                </span>
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  check_circle
                </span>
              </button>
            </form>
          )}
        </main>

        {/* Calm Privacy Note */}
        <footer className="text-center pt-gutter-sm">
          <p className="font-body text-body-md text-light-on-surface-variant">
            Your family numbers are saved securely in your Supabase database.
          </p>
        </footer>
      </div>
    </div>
  );
};
