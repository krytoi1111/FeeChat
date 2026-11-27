import { useState, useEffect, useRef, useCallback } from 'react';
import { Phone, PhoneOff, Mic, MicOff, PhoneIncoming, PhoneOutgoing } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { sendCallSignal, clearCallSignals, logCallStart, logCallUpdate } from '@/lib/api';
import { Avatar } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import type { Profile, CallSignal } from '@/lib/types';

type CallPhase = 'calling' | 'ringing' | 'connected' | 'ended';

interface CallOverlayProps {
  conversationId: string;
  otherUser: Profile;
  /** When provided, we are the caller starting the call immediately. */
  startCall: boolean;
  onClose: () => void;
}

const ICE_SERVERS: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

export function CallOverlay({ conversationId, otherUser, startCall, onClose }: CallOverlayProps) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [phase, setPhase] = useState<CallPhase>(startCall ? 'calling' : 'ringing');
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const callIdRef = useRef<string | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const phaseRef = useRef<CallPhase>(startCall ? 'calling' : 'ringing');
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const offerRetryRef = useRef<number | null>(null);
  const ringtoneRef = useRef<HTMLAudioElement | null>(null);

  const setPhaseBoth = (p: CallPhase) => { phaseRef.current = p; setPhase(p); };

  const cleanup = useCallback(() => {
    pcRef.current?.getSenders().forEach((s) => s.track?.stop());
    pcRef.current?.close();
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((t2) => t2.stop());
    localStreamRef.current = null;
    remoteStreamRef.current = null;
    if (audioRef.current) { audioRef.current.src = ''; }
    if (ringtoneRef.current) { ringtoneRef.current.pause(); ringtoneRef.current = null; }
    if (channelRef.current) { supabase.removeChannel(channelRef.current); channelRef.current = null; }
    if (offerRetryRef.current !== null) { clearInterval(offerRetryRef.current); offerRetryRef.current = null; }
  }, []);

  const endCall = useCallback(async (notifyPeer: boolean) => {
    if (notifyPeer && conversationId && user) {
      await sendCallSignal(conversationId, user.id, 'end', {});
    }
    if (phaseRef.current === 'connected') {
      setPhaseBoth('ended');
      setTimeout(onClose, 1200);
    } else {
      onClose();
    }
  }, [conversationId, user, onClose]);

  const createPeer = useCallback((convId: string) => {
    const pc = new RTCPeerConnection(ICE_SERVERS);
    pcRef.current = pc;
    localStreamRef.current?.getTracks().forEach((track) => pc.addTrack(track, localStreamRef.current!));
    remoteStreamRef.current = new MediaStream();
    pc.ontrack = (e) => {
      e.streams[0].getTracks().forEach((tr) => remoteStreamRef.current!.addTrack(tr));
      if (audioRef.current) {
        audioRef.current.srcObject = remoteStreamRef.current;
        audioRef.current.play().catch(() => {});
      }
    };
    pc.onicecandidate = (e) => {
      if (e.candidate && user) {
        sendCallSignal(convId, user.id, 'ice', e.candidate.toJSON());
      }
    };
    pc.onnegotiationneeded = () => {
      // Only the caller creates the offer; the callee waits for it.
      if (!startCall) return;
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setPhaseBoth('connected');
        if (callIdRef.current) logCallUpdate(callIdRef.current, 'accepted');
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        endCall(true);
      }
    };
    return pc;
  }, [user, endCall, startCall]);

  // ── Signaling subscription ────────────────────────────────────────────────
  useEffect(() => {
    if (!user || !conversationId) return;
    const channel = supabase.channel(`call:${conversationId}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'call_signals',
        filter: `conversation_id=eq.${conversationId}`,
      }, (payload) => {
        const sig = payload.new as CallSignal;
        if (sig.sender_id === user.id) return;
        handleSignal(sig);
      })
      .subscribe();
    channelRef.current = channel;
    return () => { supabase.removeChannel(channel); channelRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, conversationId]);

  const handleSignal = useCallback(async (sig: CallSignal) => {
    const pc = pcRef.current;
    switch (sig.type) {
      case 'offer': {
        if (!pc || phaseRef.current === 'connected') return;
        await pc.setRemoteDescription(new RTCSessionDescription(sig.payload as unknown as RTCSessionDescriptionInit));
        for (const c of pendingIceRef.current) await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        pendingIceRef.current = [];
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (user) await sendCallSignal(conversationId, user.id, 'answer', answer);
        setPhaseBoth('connected');
        break;
      }
      case 'answer': {
        if (!pc || pc.signalingState === 'stable') return;
        await pc.setRemoteDescription(new RTCSessionDescription(sig.payload as unknown as RTCSessionDescriptionInit));
        for (const c of pendingIceRef.current) await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        pendingIceRef.current = [];
        if (offerRetryRef.current !== null) { clearInterval(offerRetryRef.current); offerRetryRef.current = null; }
        break;
      }
      case 'accept': {
        // Callee pressed "Принять": as the caller, resend our offer so they can answer it.
        const desc = pc?.localDescription;
        if (startCall && pc && desc && user) {
          await sendCallSignal(conversationId, user.id, 'offer', desc);
        }
        break;
      }
      case 'ice': {
        if (pc && pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(sig.payload as RTCIceCandidateInit)).catch(() => {});
        } else if (pc) {
          pendingIceRef.current.push(sig.payload as RTCIceCandidateInit);
        }
        break;
      }
      case 'end':
      case 'reject': {
        if (phaseRef.current === 'connected') {
          setPhaseBoth('ended');
          setTimeout(onClose, 1200);
        } else {
          onClose();
        }
        break;
      }
    }
  }, [conversationId, user, onClose, startCall]);

  // ── Outgoing flow (caller) ────────────────────────────────────────────────
  useEffect(() => {
    if (!startCall || !user) return;
    let cancelled = false;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) { stream.getTracks().forEach((tr) => tr.stop()); return; }
        localStreamRef.current = stream;
        const pc = createPeer(conversationId);
        callIdRef.current = await logCallStart(conversationId, user.id, otherUser.id);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await sendCallSignal(conversationId, user.id, 'offer', offer);
        // If no answer arrives (callee's connection was not ready yet), resend the offer.
        if (offerRetryRef.current !== null) clearInterval(offerRetryRef.current);
        offerRetryRef.current = window.setInterval(() => {
          const current = pcRef.current;
          if (phaseRef.current !== 'calling' || !current) return;
          // Stop once the answer arrived (signaling moved past have-local-offer).
          if (current.signalingState !== 'have-local-offer') return;
          if (current.localDescription) sendCallSignal(conversationId, user.id, 'offer', current.localDescription);
        }, 4000);
        // Ring timeout after 45s
        setTimeout(() => {
          if (offerRetryRef.current !== null) { clearInterval(offerRetryRef.current); offerRetryRef.current = null; }
          if (phaseRef.current === 'calling') {
            if (callIdRef.current) logCallUpdate(callIdRef.current, 'missed');
            endCall(true);
          }
        }, 45000);
      } catch {
        setError(t('call.micDenied'));
        setTimeout(onClose, 2000);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startCall, user, conversationId]);

  // ── Accept flow (callee) ──────────────────────────────────────────────────
  const acceptCall = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      localStreamRef.current = stream;
      createPeer(conversationId);
      // Tell the caller we accepted; they will (re)send the offer we answer.
      if (user) await sendCallSignal(conversationId, user.id, 'accept', {});
    } catch {
      setError(t('call.micDenied'));
      setTimeout(() => endCall(false), 1500);
    }
  };

  const declineCall = async () => {
    if (callIdRef.current) logCallUpdate(callIdRef.current, 'declined');
    await sendCallSignal(conversationId, user!.id, 'reject', {});
    onClose();
  };

  // Ringtone for incoming call
  useEffect(() => {
    if (phase !== 'ringing') return;
    return () => { if (ringtoneRef.current) { ringtoneRef.current.pause(); ringtoneRef.current = null; } };
  }, [phase]);

  useEffect(() => {
    if (phase === 'connected') {
      const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
      return () => clearInterval(timer);
    }
  }, [phase]);

  // Callee: after sending accept, caller resends offer — handled in handleSignal('offer')
  // Callee: log start on mount
  useEffect(() => {
    if (!startCall && user) {
      logCallStart(conversationId, otherUser.id, user.id).then((id) => { callIdRef.current = id; });
    }
  }, [startCall, user, conversationId, otherUser]);

  const toggleMute = () => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (track) { track.enabled = muted; setMuted(!muted); }
  };

  const formatTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/90 backdrop-blur-md">
      <audio ref={audioRef} autoPlay />
      {phase === 'ringing' && (
        <div className="flex flex-col items-center animate-fade-in">
          <div className="relative mb-6">
            <div className="absolute inset-0 rounded-full bg-green-500/30 animate-ping" />
            <Avatar src={otherUser.avatar_url} username={otherUser.username} size="xl" frameStyle={otherUser.frame_style} />
          </div>
          <p className="text-lg font-semibold text-white">{otherUser.display_name}</p>
          <p className="text-sm text-gray-400 flex items-center gap-1.5 mt-1">
            <PhoneIncoming size={14} /> {t('call.incoming')}
          </p>
          <div className="flex items-center gap-8 mt-10">
            <button
              onClick={declineCall}
              className="w-14 h-14 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center text-white transition-colors"
              aria-label={t('call.decline')}
            >
              <PhoneOff size={22} />
            </button>
            <button
              onClick={acceptCall}
              className="w-14 h-14 rounded-full bg-green-500 hover:bg-green-600 flex items-center justify-center text-white transition-colors animate-pulse"
              aria-label={t('call.accept')}
            >
              <Phone size={22} />
            </button>
          </div>
        </div>
      )}

      {phase === 'calling' && (
        <div className="flex flex-col items-center animate-fade-in">
          <div className="relative mb-6">
            <div className="absolute inset-0 rounded-full bg-brand-violet/30 animate-ping" />
            <Avatar src={otherUser.avatar_url} username={otherUser.username} size="xl" frameStyle={otherUser.frame_style} />
          </div>
          <p className="text-lg font-semibold text-white">{otherUser.display_name}</p>
          <p className="text-sm text-gray-400 flex items-center gap-1.5 mt-1">
            <PhoneOutgoing size={14} /> {t('call.ringing')}
          </p>
          <button
            onClick={() => endCall(true)}
            className="w-14 h-14 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center text-white transition-colors mt-10"
            aria-label={t('call.hangup')}
          >
            <PhoneOff size={22} />
          </button>
        </div>
      )}

      {phase === 'connected' && (
        <div className="flex flex-col items-center animate-fade-in">
          <Avatar src={otherUser.avatar_url} username={otherUser.username} size="xl" frameStyle={otherUser.frame_style} />
          <p className="text-lg font-semibold text-white mt-4">{otherUser.display_name}</p>
          <p className="text-sm text-green-400 mt-1">{formatTime(seconds)}</p>
          <div className="flex items-center gap-8 mt-10">
            <button
              onClick={toggleMute}
              className={`w-14 h-14 rounded-full flex items-center justify-center text-white transition-colors ${
                muted ? 'bg-gray-600' : 'bg-white/10 hover:bg-white/20'
              }`}
              aria-label={t('call.mute')}
            >
              {muted ? <MicOff size={22} /> : <Mic size={22} />}
            </button>
            <button
              onClick={() => endCall(true)}
              className="w-14 h-14 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center text-white transition-colors"
              aria-label={t('call.hangup')}
            >
              <PhoneOff size={22} />
            </button>
          </div>
        </div>
      )}

      {phase === 'ended' && (
        <div className="flex flex-col items-center animate-fade-in">
          <Avatar src={otherUser.avatar_url} username={otherUser.username} size="xl" frameStyle={otherUser.frame_style} />
          <p className="text-lg font-semibold text-white mt-4">{otherUser.display_name}</p>
          <p className="text-sm text-gray-400 mt-1">{t('call.ended')}</p>
        </div>
      )}

      {error && <p className="text-sm text-red-400 mt-6">{error}</p>}
    </div>
  );
}

// ─── Hook: listen for incoming calls inside a chat ───────────────────────────
export function useIncomingCall(conversationId: string | null | undefined) {
  const { user } = useAuth();
  const [incomingCall, setIncomingCall] = useState<{ fromUserId: string } | null>(null);

  useEffect(() => {
    if (!user || !conversationId) return;
    const checkRecentOffer = async () => {
      const { data } = await supabase
        .from('call_signals')
        .select('sender_id, type, created_at')
        .eq('conversation_id', conversationId)
        .eq('type', 'offer')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (data && Date.now() - new Date(data.created_at).getTime() < 45000 && data.sender_id !== user.id) {
        setIncomingCall({ fromUserId: data.sender_id });
      }
    };
    checkRecentOffer();

    const channel = supabase.channel(`calls-in:${conversationId}`)
    .on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'call_signals',
      filter: `conversation_id=eq.${conversationId}`,
    }, (payload) => {
      const sig = payload.new as CallSignal;
      if (sig.sender_id !== user.id && sig.type === 'offer') {
        setIncomingCall({ fromUserId: sig.sender_id });
      }
    })
    .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, conversationId]);

  return incomingCall;
}

export { clearCallSignals };
