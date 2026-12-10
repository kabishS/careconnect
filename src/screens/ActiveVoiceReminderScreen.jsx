import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { useCareConnect } from '../context/CareConnectContext';
import { getCategoryMeta, getLanguageOption, LANGUAGE_OPTIONS } from '../data/categories';
import {
  generateHumanSpokenMessage,
  isGroqServerConfigured,
  transcribeAudioWithGroq,
  translateTextWithGroq,
} from '../services/groqVoiceService';
import { speechService } from '../services/speechService';
import { formatCallDuration } from '../utils/formatters';

function isLikelyEcho(spoken, lastAiText, aiSpeechEndedAt) {
  const a = spoken.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  const b = lastAiText.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  if (!a || !b) return false;
  const msSinceAiEnded = Date.now() - aiSpeechEndedAt;
  if (msSinceAiEnded < 280) return true;
  if (a.length >= 8 && b.includes(a)) return true;
  if (msSinceAiEnded < 2200) {
    const wordsA = a.split(/\s+/).filter((w) => w.length >= 3);
    const wordsB = new Set(b.split(/\s+/));
    if (wordsA.length >= 2) {
      const overlap = wordsA.filter((w) => wordsB.has(w)).length;
      if (overlap / wordsA.length >= 0.65) return true;
    }
  }
  return false;
}

function buildFallbackReply(spoken, callerName, language) {
  const lower = spoken.toLowerCase();
  const isDeferred = /\b(not|no|later|busy|can't|cannot|unable|extra|hard|difficult|finished|refill|after|mins|minutes|hour|hours)\b/i.test(
    lower,
  );
  if (isDeferred) {
    return {
      reply:
        language === 'ta'
          ? `Seri, parava illa. Naan ${callerName}-kitta solliduren. Vera edhavadhu udhavi venuma?`
          : `No problem at all, I will let ${callerName} know right away. Would you like me to remind you later?`,
      confirmedDone: false,
      needsFollowUp: true,
    };
  }
  return {
    reply:
      language === 'ta'
        ? `Romba nalla vishayam! Thanni niraiya kudichittu care eduthukkonga. Vera edhavadhu sollalama?`
        : `That's great to hear! Remember to drink a full glass of water too. Let me know if you need anything else.`,
    confirmedDone: true,
    needsFollowUp: false,
  };
}

export const ActiveVoiceReminderScreen = () => {
  const {
    user,
    activeCallReminder,
    reminders,
    activeCallLanguage,
    setActiveCallLanguage,
    settings,
    endActiveCall,
  } = useCareConnect();

  const reminder = activeCallReminder || reminders[0];
  const callerName = reminder?.callerName || user.name || 'Caregiver';
  const callerAvatar = reminder?.callerAvatarUrl ?? user.avatarUrl;

  const fallbackMessage =
    activeCallLanguage === 'en'
      ? reminder?.messageEn || ''
      : activeCallLanguage === reminder?.language && reminder?.messageTa
        ? reminder.messageTa
        : getCategoryMeta(reminder?.category || 'medicine').buildMessageByLang(
            activeCallLanguage,
            reminder?.memberName.split(' ')[0] || 'Loved One',
          );

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [conversationResolved, setConversationResolved] = useState(false);
  const [loudspeaker, setLoudspeaker] = useState(false);
  const [micNote, setMicNote] = useState(null);

  const [spokenMessage, setSpokenMessage] = useState(fallbackMessage);
  const [history, setHistory] = useState([]);
  const [confirmedDone, setConfirmedDone] = useState(false);
  const [needsFollowUp, setNeedsFollowUp] = useState(false);
  const [snoozeMinutes, setSnoozeMinutes] = useState(undefined);
  const [aiReportSummary, setAiReportSummary] = useState('');

  const mountedRef = useRef(true);
  const openingTriggeredRef = useRef(false);
  const groqAvailableRef = useRef(null);

  const micStreamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const sampleBufRef = useRef(null);
  const monitorTimerRef = useRef(null);

  const mediaRecorderRef = useRef(null);
  const recorderModeRef = useRef('none');
  const recordedChunksRef = useRef([]);
  const discardOnStopRef = useRef(false);
  const speechRecRef = useRef(null);
  const listenRestartTimerRef = useRef(null);

  const isSpeakingRef = useRef(false);
  const isPreparingRef = useRef(false);
  const resolvedRef = useRef(false);
  const ttsStartedAtRef = useRef(0);
  const aiSpeechEndedAtRef = useRef(0);
  const interactionTokenRef = useRef(0);

  const loudspeakerRef = useRef(loudspeaker);
  loudspeakerRef.current = loudspeaker;
  const historyRef = useRef(history);
  historyRef.current = history;
  const activeLangRef = useRef(activeCallLanguage);
  activeLangRef.current = activeCallLanguage;
  const lastAiTextRef = useRef(spokenMessage);
  lastAiTextRef.current = spokenMessage;

  const ensureGroqReady = useCallback(async () => {
    if (groqAvailableRef.current !== null) return groqAvailableRef.current;
    const ok = await isGroqServerConfigured();
    groqAvailableRef.current = ok;
    return ok;
  }, []);

  const cancelActiveRecorder = useCallback(() => {
    if (listenRestartTimerRef.current !== null) {
      window.clearTimeout(listenRestartTimerRef.current);
      listenRestartTimerRef.current = null;
    }
    if (speechRecRef.current) {
      const rec = speechRecRef.current;
      speechRecRef.current = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // Ignore
      }
    }
    if (mediaRecorderRef.current) {
      const mr = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      recorderModeRef.current = 'none';
      discardOnStopRef.current = true;
      mr.ondataavailable = null;
      mr.onstop = null;
      if (mr.state !== 'inactive') {
        try {
          mr.stop();
        } catch {
          // Ignore
        }
      }
    }
    if (mountedRef.current) {
      setIsListening(false);
    }
  }, []);

  const teardownMicSession = useCallback(() => {
    cancelActiveRecorder();
    if (monitorTimerRef.current !== null) {
      window.clearInterval(monitorTimerRef.current);
      monitorTimerRef.current = null;
    }
    if (micStreamRef.current) {
      try {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
      } catch {
        // Ignore
      }
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // Ignore
      }
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    sampleBufRef.current = null;
    speechService.setExternalMicActive(false);
  }, [cancelActiveRecorder]);

  const handleVoiceInputRef = useRef(async () => {});
  const startListeningCycleRef = useRef(() => {});

  const startSpeechRecFallback = useCallback(() => {
    if (!mountedRef.current || resolvedRef.current || isSpeakingRef.current || isPreparingRef.current) {
      return;
    }
    if (speechRecRef.current) return;

    const SpeechRecCtor = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecCtor) {
      setMicNote('Voice input is not supported in this browser.');
      return;
    }

    try {
      const rec = new SpeechRecCtor();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;
      let delivered = false;

      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        delivered = true;
        speechRecRef.current = null;
        setIsListening(false);
        if (
          transcript.trim() &&
          !isSpeakingRef.current &&
          !isPreparingRef.current &&
          !isLikelyEcho(transcript, lastAiTextRef.current, aiSpeechEndedAtRef.current)
        ) {
          void handleVoiceInputRef.current(transcript);
        } else if (mountedRef.current && !resolvedRef.current && !isSpeakingRef.current) {
          listenRestartTimerRef.current = window.setTimeout(() => startListeningCycleRef.current(), 200);
        }
      };

      rec.onerror = (ev) => {
        speechRecRef.current = null;
        setIsListening(false);
        if (ev.error === 'not-allowed') {
          setMicNote('Allow microphone permission for automatic voice replies.');
          return;
        }
        if (!delivered && mountedRef.current && !resolvedRef.current && !isSpeakingRef.current) {
          listenRestartTimerRef.current = window.setTimeout(() => startListeningCycleRef.current(), 350);
        }
      };

      rec.onend = () => {
        if (speechRecRef.current === rec) speechRecRef.current = null;
        setIsListening(false);
        if (!delivered && mountedRef.current && !resolvedRef.current && !isSpeakingRef.current && !isPreparingRef.current) {
          listenRestartTimerRef.current = window.setTimeout(() => startListeningCycleRef.current(), 200);
        }
      };

      speechRecRef.current = rec;
      rec.start();
      setIsListening(true);
      setMicNote(null);
    } catch {
      speechRecRef.current = null;
    }
  }, []);

  const vadStateRef = useRef({
    hasSpeech: false,
    speechFrames: 0,
    bargeFrames: 0,
    speechStartedAt: 0,
    lastVoiceAt: 0,
    recordingStartedAt: 0,
  });

  const startRecorderCycle = useCallback((asBarge = false) => {
    const stream = micStreamRef.current;
    if (!mountedRef.current || resolvedRef.current) return;
    if (!stream || typeof MediaRecorder === 'undefined') {
      if (!asBarge) startSpeechRecFallback();
      return;
    }
    if (!asBarge && (isSpeakingRef.current || isPreparingRef.current)) return;
    if (mediaRecorderRef.current) return;

    try {
      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      discardOnStopRef.current = false;

      const now = Date.now();
      vadStateRef.current = {
        hasSpeech: asBarge,
        speechFrames: asBarge ? 2 : 0,
        bargeFrames: 0,
        speechStartedAt: asBarge ? now : 0,
        lastVoiceAt: now,
        recordingStartedAt: now,
      };

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        if (mediaRecorderRef.current === recorder) {
          mediaRecorderRef.current = null;
          recorderModeRef.current = 'none';
        }
        const shouldDiscard = discardOnStopRef.current;
        const vad = vadStateRef.current;
        const speechDurationMs = vad.hasSpeech ? Date.now() - vad.speechStartedAt : 0;
        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });

        if (mountedRef.current) setIsListening(false);
        if (shouldDiscard || !mountedRef.current || resolvedRef.current) return;

        if (
          vad.hasSpeech &&
          speechDurationMs >= 260 &&
          blob.size > 1000 &&
          !isSpeakingRef.current &&
          !isPreparingRef.current
        ) {
          isPreparingRef.current = true;
          setIsPreparing(true);
          try {
            const text = await transcribeAudioWithGroq(blob, activeLangRef.current);
            if (!mountedRef.current) return;
            if (
              text.trim() &&
              !isSpeakingRef.current &&
              !isLikelyEcho(text, lastAiTextRef.current, aiSpeechEndedAtRef.current)
            ) {
              await handleVoiceInputRef.current(text);
              return;
            }
          } catch {
            // Silently recover & keep continuous listening active
          }
          if (mountedRef.current) {
            isPreparingRef.current = false;
            setIsPreparing(false);
          }
        }

        if (mountedRef.current && !resolvedRef.current && !isSpeakingRef.current && !isPreparingRef.current) {
          listenRestartTimerRef.current = window.setTimeout(() => startListeningCycleRef.current(), 60);
        }
      };

      mediaRecorderRef.current = recorder;
      recorderModeRef.current = asBarge ? 'barge' : 'listening';
      recorder.start(200);
      setIsListening(true);
      setMicNote(null);
    } catch {
      mediaRecorderRef.current = null;
      recorderModeRef.current = 'none';
      if (!asBarge) startSpeechRecFallback();
    }
  }, [startSpeechRecFallback]);

  startListeningCycleRef.current = () => startRecorderCycle(false);

  const initContinuousMicSession = useCallback(async () => {
    if (micStreamRef.current || !navigator.mediaDevices?.getUserMedia) {
      if (!navigator.mediaDevices?.getUserMedia) {
        startSpeechRecFallback();
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      micStreamRef.current = stream;
      speechService.setExternalMicActive(true);
      void speechService.setEarpieceMode(!loudspeakerRef.current);
      setMicNote(null);

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => undefined);
        }
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        src.connect(analyser);
        analyserRef.current = analyser;
        sampleBufRef.current = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      }

      if (monitorTimerRef.current !== null) {
        window.clearInterval(monitorTimerRef.current);
      }

      monitorTimerRef.current = window.setInterval(() => {
        if (!mountedRef.current || resolvedRef.current) return;
        const analyser = analyserRef.current;
        const sampleBuf = sampleBufRef.current;
        let rms = 0;

        if (analyser && sampleBuf) {
          analyser.getByteTimeDomainData(sampleBuf);
          let sumSq = 0;
          for (let i = 0; i < sampleBuf.length; i += 1) {
            const v = (sampleBuf[i] - 128) / 128;
            sumSq += v * v;
          }
          rms = Math.sqrt(sumSq / sampleBuf.length);
          const normalized = Math.min(1, Math.max(0, (rms - 0.008) * 7.5));
          setMicLevel(normalized);
        }

        const now = Date.now();

        if (isSpeakingRef.current && !isPreparingRef.current) {
          const bargeThreshold = loudspeakerRef.current ? 0.088 : 0.055;
          if (now - ttsStartedAtRef.current > 650 && rms >= bargeThreshold) {
            vadStateRef.current.bargeFrames += 1;
            if (vadStateRef.current.bargeFrames >= 4) {
              vadStateRef.current.bargeFrames = 0;
              interactionTokenRef.current += 1;
              speechService.stop();
              isSpeakingRef.current = false;
              setIsSpeaking(false);
              aiSpeechEndedAtRef.current = now;
              startRecorderCycle(true);
            }
          } else {
            vadStateRef.current.bargeFrames = 0;
          }
          return;
        }

        if (isPreparingRef.current) return;

        const mr = mediaRecorderRef.current;
        if (!mr || mr.state !== 'recording') return;

        const vad = vadStateRef.current;
        if (rms >= 0.022) {
          vad.speechFrames += 1;
          vad.lastVoiceAt = now;
          if (vad.speechFrames >= 2 && !vad.hasSpeech) {
            vad.hasSpeech = true;
            vad.speechStartedAt = now;
          }
        }

        const elapsed = now - vad.recordingStartedAt;
        const silenceMs = now - vad.lastVoiceAt;
        const endOfUtterance = vad.hasSpeech && silenceMs >= 720 && elapsed >= 900;
        const maxUtterance = vad.hasSpeech && elapsed >= 9500;
        const silentRotate = !vad.hasSpeech && elapsed >= 6000;

        if (endOfUtterance || maxUtterance) {
          discardOnStopRef.current = false;
          mr.stop();
        } else if (silentRotate) {
          discardOnStopRef.current = true;
          mr.onstop = () => {
            if (mediaRecorderRef.current === mr) {
              mediaRecorderRef.current = null;
              recorderModeRef.current = 'none';
            }
            if (mountedRef.current && !resolvedRef.current && !isSpeakingRef.current && !isPreparingRef.current) {
              startRecorderCycle(false);
            }
          };
          mr.stop();
        }
      }, 60);

      if (!isSpeakingRef.current && !isPreparingRef.current && !resolvedRef.current) {
        startRecorderCycle(false);
      }
    } catch {
      setMicNote('Allow microphone permission so CareConnect can hear your voice.');
    }
  }, [startRecorderCycle, startSpeechRecFallback]);

  const playSpokenMessage = useCallback(
    async (text, lang, useLoudspeaker, listenAfter = true, turnToken) => {
      if (!text.trim()) {
        isPreparingRef.current = false;
        setIsPreparing(false);
        if (listenAfter && !resolvedRef.current) startListeningCycleRef.current();
        return;
      }
      if (turnToken !== undefined && turnToken !== interactionTokenRef.current) return;

      cancelActiveRecorder();
      isSpeakingRef.current = true;
      vadStateRef.current.bargeFrames = 0;
      ttsStartedAtRef.current = Date.now();
      speechService.setPreferredVoice(settings.preferredVoice);

      const res = await speechService.speakHumanVoice({
        text,
        englishFallbackText: reminder?.messageEn,
        language: lang,
        speed: settings.speakingSpeed,
        loudspeaker: useLoudspeaker,
        onStart: () => {
          if (mountedRef.current) {
            isSpeakingRef.current = true;
            ttsStartedAtRef.current = Date.now();
            setIsSpeaking(true);
          }
        },
        onEnd: () => {
          aiSpeechEndedAtRef.current = Date.now();
          isSpeakingRef.current = false;
          if (mountedRef.current) {
            setIsSpeaking(false);
            if (listenAfter && !resolvedRef.current) {
              listenRestartTimerRef.current = window.setTimeout(
                () => startListeningCycleRef.current(),
                320,
              );
            }
          }
        },
      });

      if (!res.supported && mountedRef.current) {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        if (listenAfter && !resolvedRef.current) {
          listenRestartTimerRef.current = window.setTimeout(
            () => startListeningCycleRef.current(),
            200,
          );
        }
      }
    },
    [cancelActiveRecorder, reminder?.messageEn, settings.preferredVoice, settings.speakingSpeed],
  );

  const handleVoiceInput = useCallback(
    async (spoken) => {
      const clean = spoken.trim();
      if (!clean || !reminder) {
        isPreparingRef.current = false;
        if (mountedRef.current) setIsPreparing(false);
        return;
      }

      const myToken = ++interactionTokenRef.current;
      cancelActiveRecorder();
      setMicNote(null);
      const nextHistory = [...historyRef.current, { role: 'user', text: clean }];
      setHistory(nextHistory);
      isPreparingRef.current = true;
      setIsPreparing(true);

      let aiReply = '';
      let stopAfter = false;
      try {
        const groqOk = await ensureGroqReady();
        if (groqOk) {
          const res = await generateHumanSpokenMessage({
            reminder,
            callerName,
            language: activeLangRef.current,
            history: nextHistory,
            userSaid: clean,
            isOpening: false,
          });
          if (myToken !== interactionTokenRef.current) return;
          aiReply = res.reply;
          if (res.reportSummary) setAiReportSummary(res.reportSummary);
          if (res.snoozeMinutes) setSnoozeMinutes(res.snoozeMinutes);
          if (res.needsFollowUp) {
            setConfirmedDone(false);
            setNeedsFollowUp(true);
          } else if (res.confirmedDone) {
            setConfirmedDone(true);
            setNeedsFollowUp(false);
            setSnoozeMinutes(undefined);
          }
          if (res.shouldStopListening) {
            stopAfter = true;
            resolvedRef.current = true;
            setConversationResolved(true);
          }
        }
      } catch {
        // Fallback below guarantees audible reply
      }

      if (!mountedRef.current || myToken !== interactionTokenRef.current) return;
      if (!aiReply) {
        const fb = buildFallbackReply(clean, callerName, activeLangRef.current);
        aiReply = fb.reply;
        if (fb.needsFollowUp) {
          setConfirmedDone(false);
          setNeedsFollowUp(true);
        } else if (fb.confirmedDone) {
          setConfirmedDone(true);
          setNeedsFollowUp(false);
        }
      }

      isPreparingRef.current = false;
      setIsPreparing(false);
      setSpokenMessage(aiReply);
      setHistory((prev) => [...prev, { role: 'assistant', text: aiReply }]);
      await playSpokenMessage(
        aiReply,
        activeLangRef.current,
        loudspeakerRef.current,
        !stopAfter,
        myToken,
      );
    },
    [callerName, cancelActiveRecorder, ensureGroqReady, playSpokenMessage, reminder],
  );

  handleVoiceInputRef.current = handleVoiceInput;

  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    if (openingTriggeredRef.current) {
      return () => {
        mountedRef.current = false;
        teardownMicSession();
        speechService.stop();
      };
    }
    openingTriggeredRef.current = true;

    void initContinuousMicSession();

    const startHumanVoice = async () => {
      if (!reminder) return;
      const myToken = ++interactionTokenRef.current;
      isPreparingRef.current = true;
      setIsPreparing(true);
      let messageToSpeak = fallbackMessage;

      try {
        const groqOk = await ensureGroqReady();
        if (groqOk) {
          const res = await generateHumanSpokenMessage({
            reminder,
            callerName,
            language: activeCallLanguage,
            isOpening: true,
          });
          if (res.reply) {
            messageToSpeak = res.reply;
          }
        }
      } catch {
        // Fallback
      }

      if (!mountedRef.current || myToken !== interactionTokenRef.current) return;
      isPreparingRef.current = false;
      setIsPreparing(false);
      setSpokenMessage(messageToSpeak);
      setHistory(messageToSpeak ? [{ role: 'assistant', text: messageToSpeak }] : []);
      await playSpokenMessage(
        messageToSpeak,
        activeCallLanguage,
        loudspeakerRef.current,
        true,
        myToken,
      );
    };

    void startHumanVoice();

    return () => {
      mountedRef.current = false;
      teardownMicSession();
      speechService.stop();
    };
  }, []);

  const handleLanguageChange = async (nextLang) => {
    setActiveCallLanguage(nextLang);
    if (!reminder) return;

    const myToken = ++interactionTokenRef.current;
    cancelActiveRecorder();
    isPreparingRef.current = true;
    setIsPreparing(true);
    let nextText = await translateTextWithGroq({
      text: spokenMessage || reminder.messageEn,
      targetLanguage: nextLang,
    });
    if (!mountedRef.current || myToken !== interactionTokenRef.current) return;
    isPreparingRef.current = false;
    setIsPreparing(false);

    if (!nextText) {
      nextText = getCategoryMeta(reminder.category).buildMessageByLang(
        nextLang,
        reminder.memberName.split(' ')[0] || 'Loved One',
      );
    }

    setSpokenMessage(nextText);
    setHistory((prev) => [...prev, { role: 'assistant', text: nextText }]);
    await playSpokenMessage(nextText, nextLang, loudspeaker, !conversationResolved, myToken);
  };

  const handleToggleOutputMode = () => {
    const next = !loudspeaker;
    setLoudspeaker(next);
    loudspeakerRef.current = next;
    void speechService.setEarpieceMode(!next);
    if (isSpeaking && !speechService.isPlayingDirectAudio()) {
      const myToken = ++interactionTokenRef.current;
      void playSpokenMessage(spokenMessage, activeCallLanguage, next, !conversationResolved, myToken);
    }
  };

  const handleEndCall = () => {
    interactionTokenRef.current += 1;
    isPreparingRef.current = false;
    isSpeakingRef.current = false;
    teardownMicSession();
    speechService.stop();
    const receiverName = reminder?.memberName || 'Receiver';
    const durationStr = formatCallDuration(elapsedSeconds);
    const userReplies = history.filter((t) => t.role === 'user').map((t) => t.text);
    const lastReply = userReplies[userReplies.length - 1];

    const headline =
      aiReportSummary ||
      (lastReply
        ? `${receiverName} said "${lastReply}" (${
            snoozeMinutes
              ? `Snoozed ${snoozeMinutes} mins`
              : needsFollowUp
                ? 'Needs follow-up'
                : 'Confirmed Done'
          })`
        : `${receiverName} attended "${reminder?.title || 'Voice Reminder'}" (${durationStr}).`);

    const transcriptLines = history.map((turn) => {
      const label = turn.role === 'assistant' ? 'AI' : receiverName;
      return `${label}: ${turn.text}`;
    });

    const summary =
      transcriptLines.length > 0
        ? `${headline}\n---\n${transcriptLines.join('\n')}`
        : headline;

    endActiveCall(elapsedSeconds, {
      confirmedDone: !needsFollowUp && confirmedDone,
      snoozeMinutes,
      summary,
    });
  };

  const langOpt = getLanguageOption(activeCallLanguage);
  const orbScale = isListening ? 1 + micLevel * 0.34 : isSpeaking ? 1.08 : 1;

  return (
    <div className="cc-call-shell">
      <main className="cc-call-inner">
        <header className="d-flex align-items-center justify-content-between gap-2">
          <div
            className="d-inline-flex align-items-center gap-2 px-3 py-1 rounded-pill"
            style={{ backgroundColor: 'rgba(255,255,255,0.16)' }}
          >
            <span
              className="rounded-circle d-inline-block"
              style={{ width: '10px', height: '10px', backgroundColor: '#22C55E' }}
              aria-hidden="true"
            />
            <span className="cc-font-mono small fw-bold">{formatCallDuration(elapsedSeconds)}</span>
          </div>

          <label className="d-inline-flex align-items-center gap-1 px-2 py-1 rounded-pill bg-white shadow-sm" style={{ color: 'var(--cc-primary)' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '16px' }} aria-hidden="true">
              translate
            </span>
            <select
              aria-label="Speaking language"
              value={activeCallLanguage}
              onChange={(e) => void handleLanguageChange(e.target.value)}
              className="border-0 bg-transparent small fw-bold"
              style={{ color: 'var(--cc-primary)', outline: 'none' }}
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.shortLabel}
                </option>
              ))}
            </select>
          </label>
        </header>

        <section className="d-flex flex-column align-items-center text-center gap-3 my-auto">
          <div className="position-relative d-flex align-items-center justify-content-center" style={{ width: '176px', height: '176px' }}>
            <div
              className="position-absolute top-0 start-0 w-100 h-100 rounded-circle"
              style={{
                backgroundColor: 'rgba(255,255,255,0.15)',
                transform: `scale(${orbScale})`,
                transition: 'transform 150ms ease',
              }}
              aria-hidden="true"
            />
            <div
              className="position-absolute rounded-circle"
              style={{
                inset: '12px',
                backgroundColor: 'rgba(255,255,255,0.2)',
                transform: `scale(${1 + (isListening ? micLevel * 0.18 : 0)})`,
                transition: 'transform 150ms ease',
              }}
              aria-hidden="true"
            />
            <Avatar
              src={callerAvatar}
              name={callerName}
              size={112}
              className="position-relative shadow-lg"
              style={{ border: '4px solid rgba(255,255,255,0.9)' }}
            />
          </div>

          <div>
            <h1 className="display-6 fw-bold mb-1">{callerName}</h1>
            <p className="mb-2 opacity-90">
              {reminder?.title || 'Voice Reminder'} • {langOpt.shortLabel}
            </p>
            <span
              className="d-inline-flex align-items-center gap-1 px-3 py-1 rounded-pill small fw-bold"
              style={{ backgroundColor: 'rgba(255,255,255,0.16)' }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '16px' }} aria-hidden="true">
                {isPreparing
                  ? 'auto_awesome'
                  : isSpeaking
                    ? loudspeaker
                      ? 'volume_up'
                      : 'phone_in_talk'
                    : isListening
                      ? 'graphic_eq'
                      : 'call'}
              </span>
              <span>
                {isPreparing
                  ? history.length > 0
                    ? 'Thinking...'
                    : 'Connecting...'
                  : isSpeaking
                    ? loudspeaker
                      ? 'Speaking (Speaker) — Speak anytime'
                      : 'Speaking (Earpiece) — Speak anytime'
                    : isListening
                      ? confirmedDone
                        ? 'Confirmed ✓ • Listening...'
                        : 'Listening... Speak anytime'
                      : conversationResolved
                        ? 'Call Finished — Tap End Call'
                        : 'Call Connected'}
              </span>
            </span>
          </div>

          <div
            className="d-flex align-items-center justify-content-center gap-2"
            style={{ height: '48px' }}
            aria-label={isSpeaking || isListening ? 'Voice active' : 'Voice ready'}
          >
            {[
              { h: '24px', delay: '' },
              { h: '44px', delay: 'wave-bar-delay-1' },
              { h: '32px', delay: 'wave-bar-delay-2' },
              { h: '48px', delay: 'wave-bar-delay-3' },
              { h: '32px', delay: 'wave-bar-delay-1' },
              { h: '44px', delay: 'wave-bar-delay-2' },
              { h: '24px', delay: '' },
            ].map((bar, idx) => (
              <span
                key={idx}
                className={`rounded-pill bg-white ${
                  isSpeaking || isListening ? `wave-bar ${bar.delay}` : 'wave-bar-idle'
                }`}
                style={{ width: '8px', height: bar.h, opacity: 0.9 }}
              />
            ))}
          </div>

          {micNote && <p className="small opacity-90 mb-0 px-3">{micNote}</p>}
        </section>

        <footer className="d-flex align-items-center justify-content-center gap-4 pb-2">
          <div className="d-flex flex-column align-items-center gap-1">
            <button
              type="button"
              onClick={handleToggleOutputMode}
              className="btn rounded-circle d-flex align-items-center justify-content-center shadow-lg"
              style={{
                width: '64px',
                height: '64px',
                backgroundColor: loudspeaker ? '#ffffff' : 'rgba(255,255,255,0.2)',
                color: loudspeaker ? 'var(--cc-primary)' : '#ffffff',
                border: loudspeaker ? '0' : '1px solid rgba(255,255,255,0.4)',
              }}
              aria-label={loudspeaker ? 'Loudspeaker On' : 'Phone Earpiece Mode'}
            >
              <span
                className="material-symbols-outlined"
                style={{
                  fontSize: '28px',
                  ...(loudspeaker ? { fontVariationSettings: "'FILL' 1" } : {}),
                }}
                aria-hidden="true"
              >
                {loudspeaker ? 'volume_up' : 'phone_in_talk'}
              </span>
            </button>
            <span className="small fw-bold opacity-90">
              {loudspeaker ? 'Speaker' : 'Earpiece'}
            </span>
          </div>

          <div className="d-flex flex-column align-items-center gap-1">
            <button
              type="button"
              onClick={handleEndCall}
              aria-label="End Call"
              className="btn rounded-pill d-flex align-items-center justify-content-center shadow-lg text-white border-0"
              style={{
                width: '80px',
                height: '64px',
                backgroundColor: 'var(--cc-call-decline)',
              }}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontSize: '30px', fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                call_end
              </span>
            </button>
            <span className="small fw-bold opacity-90">End Call</span>
          </div>
        </footer>
      </main>
    </div>
  );
};
