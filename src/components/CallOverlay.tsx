import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Phone, PhoneOff, Mic, MicOff, PhoneIncoming, PhoneOutgoing, Video, VideoOff,
  Settings, UserPlus, X, Loader2, Volume2, Waves, Check, Users,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import {
  sendCallSignal, clearCallSignals, logCallStart, logCallUpdate,
  createGroupCall, joinGroupCall, leaveGroupCall, endGroupCall, sendGroupSignal, getGroupCallMembers,
  getFriends, createConversation, sendGroupInvite,
} from '@/lib/api';
import { Avatar } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import type { Profile, CallSignal, GroupCallSignal } from '@/lib/types';

type CallPhase = 'calling' | 'ringing' | 'connected' | 'ended';

interface CallOverlayProps {
  conversationId: string;
  otherUser: Profile;
  /** When provided, we are the caller starting the call immediately. */
  startCall: boolean;
  onClose: () => void;
}

const ICE_SERVERS: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

interface MediaPrefs {
  micId: string | null;
  outputId: string | null;
  noiseSuppression: boolean;
  echoCancellation: boolean;
  autoGain: boolean;
}

/** Apply output device + processing prefs to an existing stream/element. */
async function applyOutputDevice(audioEl: HTMLAudioElement | null, outputId: string | null) {
  if (!audioEl) return;
  const anyEl = audioEl as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
  if (outputId && anyEl.setSinkId) {
    try { await anyEl.setSinkId(outputId); } catch { /* device may have vanished */ }
  }
}

function listMics(): Promise<MediaDeviceInfo[]> {
  return navigator.mediaDevices.enumerateDevices().then((all) => all.filter((d) => d.kind === 'audioinput'));
}

function listSpeakers(): Promise<MediaDeviceInfo[]> {
  return navigator.mediaDevices.enumerateDevices().then((all) => all.filter((d) => d.kind === 'audiooutput'));
}

export function CallOverlay({ conversationId, otherUser, startCall, onClose }: CallOverlayProps) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [phase, setPhase] = useState<CallPhase>(startCall ? 'calling' : 'ringing');
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [isGroup, setIsGroup] = useState(false);
  const [groupCallId, setGroupCallId] = useState<string | null>(null);
  const [remoteVideoOn, setRemoteVideoOn] = useState(false);
  // Group participants other than me and the original peer
  const [groupPeers, setGroupPeers] = useState<Profile[]>([]);

  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [speakers, setSpeakers] = useState<MediaDeviceInfo[]>([]);
  const [prefs, setPrefs] = useState<MediaPrefs>({ micId: null, outputId: null, noiseSuppression: true, echoCancellation: true, autoGain: true });

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const callIdRef = useRef<string | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const phaseRef = useRef<CallPhase>(startCall ? 'calling' : 'ringing');
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const offerRetryRef = useRef<number | null>(null);
  const ringtoneRef = useRef<HTMLAudioElement | null>(null);
  const prefsRef = useRef<MediaPrefs>(prefs);
  prefsRef.current = prefs;
  // Group mode state kept in refs so signal handlers see fresh values
  const isGroupRef = useRef(false);
  const groupCallIdRef = useRef<string | null>(null);
  const groupPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const groupVideosRef = useRef<Map<string, MediaStream>>(new Map());
  const [groupRemoteStreams, setGroupRemoteStreams] = useState<Map<string, MediaStream>>(new Map());

  const setPhaseBoth = (p: CallPhase) => { phaseRef.current = p; setPhase(p); };

  /** HARD STOP: every local track + every peer connection. */
  const stopAllLocalMedia = useCallback(() => {
    localStreamRef.current?.getTracks().forEach((tr) => {
      tr.stop();
      tr.enabled = false;
    });
    localStreamRef.current = null;
    // 1:1 peer
    if (pcRef.current) {
      pcRef.current.getSenders().forEach((s) => { try { s.track?.stop(); } catch { /* already stopped */ } });
      pcRef.current.close();
      pcRef.current = null;
    }
    // group peers
    for (const pc of groupPeersRef.current.values()) {
      pc.getSenders().forEach((s) => { try { s.track?.stop(); } catch { /* already stopped */ } });
      pc.close();
    }
    groupPeersRef.current.clear();
    groupVideosRef.current.clear();
    setGroupRemoteStreams(new Map());
  }, []);

  const cleanup = useCallback(() => {
    stopAllLocalMedia();
    remoteStreamRef.current = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (audioRef.current) { audioRef.current.srcObject = null; audioRef.current.src = ''; }
    if (ringtoneRef.current) { ringtoneRef.current.pause(); ringtoneRef.current = null; }
    if (channelRef.current) { supabase.removeChannel(channelRef.current); channelRef.current = null; }
    if (offerRetryRef.current !== null) { clearInterval(offerRetryRef.current); offerRetryRef.current = null; }
  }, [stopAllLocalMedia]);

  const endCall = useCallback(async (notifyPeer: boolean) => {
    if (notifyPeer && user) {
      if (isGroupRef.current && groupCallIdRef.current) {
        await sendGroupSignal(groupCallIdRef.current, user.id, 'leave', {});
        await leaveGroupCall(groupCallIdRef.current, user.id);
      } else if (conversationId) {
        await sendCallSignal(conversationId, user.id, 'end', {});
      }
    }
    // Stop microphone/camera immediately on hang-up, even mid-call.
    stopAllLocalMedia();
    if (phaseRef.current === 'connected') {
      setPhaseBoth('ended');
      setTimeout(onClose, 1200);
    } else {
      onClose();
    }
  }, [conversationId, user, onClose, stopAllLocalMedia]);

  /** (Re)acquire the mic with current device + processing prefs; swap tracks live. */
  const getAudioStream = useCallback(async (withVideo: boolean): Promise<MediaStream> => {
    const p = prefsRef.current;
    const constraints: MediaStreamConstraints = {
      audio: {
        deviceId: p.micId ? { exact: p.micId } : undefined,
        noiseSuppression: p.noiseSuppression,
        echoCancellation: p.echoCancellation,
        autoGainControl: p.autoGain,
      },
      video: withVideo ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } : false,
    };
    return navigator.mediaDevices.getUserMedia(constraints);
  }, []);

  const createPeer = useCallback((onConnected?: () => void) => {
    const pc = new RTCPeerConnection(ICE_SERVERS);
    pcRef.current = pc;
    localStreamRef.current?.getTracks().forEach((track) => pc.addTrack(track, localStreamRef.current!));
    remoteStreamRef.current = new MediaStream();
    pc.ontrack = (e) => {
      e.streams[0].getTracks().forEach((tr) => {
        if (!remoteStreamRef.current!.getTracks().some((x) => x.id === tr.id)) remoteStreamRef.current!.addTrack(tr);
      });
      if (audioRef.current) {
        audioRef.current.srcObject = remoteStreamRef.current;
        audioRef.current.play().catch(() => {});
        applyOutputDevice(audioRef.current, prefsRef.current.outputId);
      }
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStreamRef.current;
      if (e.streams[0].getVideoTracks().length > 0) setRemoteVideoOn(true);
    };
    pc.onicecandidate = (e) => {
      if (e.candidate && user) {
        if (isGroupRef.current && groupCallIdRef.current) {
          // In group mode this 1:1 pc is not used; ICE goes through group peers.
        } else {
          sendCallSignal((pc as RTCPeerConnection & { convId?: string }).convId ?? conversationId, user.id, 'ice', e.candidate.toJSON());
        }
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setPhaseBoth('connected');
        onConnected?.();
        if (callIdRef.current) logCallUpdate(callIdRef.current, 'accepted');
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        endCall(true);
      }
    };
    return pc;
  }, [user, endCall, conversationId]);

  // ── 1:1 signaling subscription ────────────────────────────────────────────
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

  // ── Group signaling subscription ─────────────────────────────────────────
  useEffect(() => {
    if (!user || !groupCallId) return;
    const channel = supabase.channel(`group-call:${groupCallId}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'group_call_signals',
        filter: `call_id=eq.${groupCallId}`,
      }, (payload) => {
        const sig = payload.new as GroupCallSignal;
        if (sig.sender_id === user.id) return;
        handleGroupSignal(sig);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, groupCallId]);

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
      case 'video': {
        setRemoteVideoOn(Boolean((sig.payload as { on?: boolean }).on));
        break;
      }
      case 'switch': {
        // The peer upgraded this 1:1 call to a group room; join it.
        const callId = (sig.payload as { callId?: string }).callId;
        if (callId && user) {
          isGroupRef.current = true;
          setGroupCallId(callId);
          setIsGroup(true);
          await joinGroupCall(callId, user.id);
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

  // ── Group signaling ──────────────────────────────────────────────────────
  const ensureGroupPeer = useCallback((peerId: string, initiator: boolean): RTCPeerConnection => {
    const existing = groupPeersRef.current.get(peerId);
    if (existing) return existing;
    const pc = new RTCPeerConnection(ICE_SERVERS);
    localStreamRef.current?.getTracks().forEach((tr) => pc.addTrack(tr, localStreamRef.current!));
    const remote = new MediaStream();
    pc.ontrack = (e) => {
      e.streams[0].getTracks().forEach((tr) => { if (!remote.getTracks().some((x) => x.id === tr.id)) remote.addTrack(tr); });
      groupVideosRef.current.set(peerId, remote);
      setGroupRemoteStreams(new Map(groupVideosRef.current));
      if (e.streams[0].getVideoTracks().length > 0) {
        // peer video arrives with the stream; UI reads video track presence
      }
    };
    pc.onicecandidate = (e) => {
      if (e.candidate && user && groupCallIdRef.current) {
        sendGroupSignal(groupCallIdRef.current, user.id, 'ice', e.candidate.toJSON(), peerId);
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') setPhaseBoth('connected');
    };
    groupPeersRef.current.set(peerId, pc);
    if (initiator) {
      pc.onnegotiationneeded = async () => {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          if (groupCallIdRef.current && user) await sendGroupSignal(groupCallIdRef.current, user.id, 'offer', offer, peerId);
        } catch { /* peer gone */ }
      };
    }
    return pc;
  }, [user]);

  const handleGroupSignal = useCallback(async (sig: GroupCallSignal) => {
    switch (sig.type) {
      case 'invite': {
        // Handled at chat level (incoming call banner); ignore inside overlay.
        break;
      }
      case 'accept': {
        // Someone joined: members with smaller id initiate to keep exactly one initiator per pair.
        if (!user) return;
        if (sig.sender_id < user.id) {
          const pc = ensureGroupPeer(sig.sender_id, true);
          if (pc.signalingState === 'stable' && pc.connectionState !== 'connected') {
            try {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              if (groupCallIdRef.current) await sendGroupSignal(groupCallIdRef.current, user.id, 'offer', offer, sig.sender_id);
            } catch { /* ignore */ }
          }
        }
        break;
      }
      case 'offer': {
        if (!user || sig.target_id !== user.id) return;
        const pc = ensureGroupPeer(sig.sender_id, false);
        await pc.setRemoteDescription(new RTCSessionDescription(sig.payload as unknown as RTCSessionDescriptionInit));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (groupCallIdRef.current) await sendGroupSignal(groupCallIdRef.current, user.id, 'answer', answer, sig.sender_id);
        break;
      }
      case 'answer': {
        if (!user || sig.target_id !== user.id) return;
        const pc = groupPeersRef.current.get(sig.sender_id);
        if (pc && pc.signalingState !== 'stable') {
          await pc.setRemoteDescription(new RTCSessionDescription(sig.payload as unknown as RTCSessionDescriptionInit));
        }
        break;
      }
      case 'ice': {
        if (sig.target_id && sig.target_id !== user?.id) return;
        const pc = groupPeersRef.current.get(sig.sender_id);
        if (pc && pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(sig.payload as RTCIceCandidateInit)).catch(() => {});
        }
        break;
      }
      case 'video': {
        // broadcast: peer toggled camera
        break;
      }
      case 'leave':
      case 'end': {
        const pc = groupPeersRef.current.get(sig.sender_id);
        if (pc) { pc.close(); groupPeersRef.current.delete(sig.sender_id); }
        groupVideosRef.current.delete(sig.sender_id);
        setGroupRemoteStreams(new Map(groupVideosRef.current));
        setGroupPeers((prev) => prev.filter((p) => p.id !== sig.sender_id));
        break;
      }
    }
  }, [user, ensureGroupPeer]);

  // Load group member list once in group mode
  useEffect(() => {
    if (!groupCallId) return;
    getGroupCallMembers(groupCallId).then((members) => {
      setGroupPeers(members.filter((m) => m.id !== user?.id));
    });
  }, [groupCallId, user]);

  /** Upgrade this 1:1 call to a group room and invite people. */
  const upgradeToGroup = useCallback(async () => {
    if (!user || isGroupRef.current) return;
    const callId = await createGroupCall(user.id);
    if (!callId) return;
    groupCallIdRef.current = callId;
    isGroupRef.current = true;
    setGroupCallId(callId);
    setIsGroup(true);
    await joinGroupCall(callId, user.id);
    await sendCallSignal(conversationId, user.id, 'switch', { callId });
    setShowInvite(true);
  }, [user, conversationId]);

  // ── Outgoing flow (caller) ────────────────────────────────────────────────
  useEffect(() => {
    if (!startCall || !user) return;
    let cancelled = false;
    (async () => {
      try {
        const stream = await getAudioStream(false);
        if (cancelled) { stream.getTracks().forEach((tr) => tr.stop()); return; }
        localStreamRef.current = stream;
        const pc = createPeer();
        callIdRef.current = await logCallStart(conversationId, user.id, otherUser.id);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await sendCallSignal(conversationId, user.id, 'offer', offer);
        // If no answer arrives (callee's connection was not ready yet), resend the offer.
        if (offerRetryRef.current !== null) clearInterval(offerRetryRef.current);
        offerRetryRef.current = window.setInterval(() => {
          const current = pcRef.current;
          if (phaseRef.current !== 'calling' || !current) return;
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
      const stream = await getAudioStream(false);
      localStreamRef.current = stream;
      createPeer();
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

  useEffect(() => {
    if (phase === 'connected') {
      const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
      return () => clearInterval(timer);
    }
  }, [phase]);

  // Callee: log start on mount
  useEffect(() => {
    if (!startCall && user) {
      logCallStart(conversationId, otherUser.id, user.id).then((id) => { callIdRef.current = id; });
    }
  }, [startCall, user, conversationId, otherUser]);

  // Final safety: when the overlay unmounts, kill all media unconditionally.
  useEffect(() => cleanup, [cleanup]);

  const toggleMute = () => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (track) { track.enabled = muted; setMuted(!muted); }
  };

  /** Turn camera on/off mid-call (1:1 and group); stops the device when off. */
  const toggleCamera = useCallback(async () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const vTrack = stream.getVideoTracks()[0];
    if (cameraOn) {
      // Camera OFF: stop the hardware, remove from all streams and peers.
      if (vTrack) {
        stream.removeTrack(vTrack);
        vTrack.stop();
      }
      const senders = [
        ...(pcRef.current ? pcRef.current.getSenders() : []),
        ...[...groupPeersRef.current.values()].flatMap((pc) => pc.getSenders()),
      ];
      const videoSender = senders.find((s) => s.track?.kind === 'video');
      if (videoSender) { try { await videoSender.replaceTrack(null); } catch { /* peer gone */ } }
      setCameraOn(false);
      if (localVideoRef.current) localVideoRef.current.srcObject = null;
    } else {
      try {
        const cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } });
        const camTrack = cam.getVideoTracks()[0];
        stream.addTrack(camTrack);
        const senders = [
          ...(pcRef.current ? pcRef.current.getSenders() : []),
          ...[...groupPeersRef.current.values()].flatMap((pc) => pc.getSenders()),
        ];
        const videoSender = senders.find((s) => s.track?.kind === 'video');
        if (videoSender) await videoSender.replaceTrack(camTrack);
        else {
          if (pcRef.current) pcRef.current.addTrack(camTrack, stream);
          for (const pc of groupPeersRef.current.values()) pc.addTrack(camTrack, stream);
        }
        if (localVideoRef.current) localVideoRef.current.srcObject = new MediaStream([camTrack]);
        setCameraOn(true);
      } catch {
        setError(t('call.cameraDenied'));
        setTimeout(() => setError(null), 2500);
        return;
      }
    }
    // Notify peers
    const payload = { on: !cameraOn };
    if (isGroupRef.current && groupCallIdRef.current && user) {
      await sendGroupSignal(groupCallIdRef.current, user.id, 'video', payload);
    } else if (user) {
      await sendCallSignal(conversationId, user.id, 'video', payload);
    }
  }, [cameraOn, conversationId, user]);

  /** Re-read device lists + apply when settings open. */
  const openSettings = useCallback(async () => {
    try {
      const [micList, spkList] = await Promise.all([listMics(), listSpeakers()]);
      setMics(micList);
      setSpeakers(spkList);
    } catch { /* enumeration unavailable */ }
    setShowSettings(true);
  }, []);

  /** Switch microphone: re-acquire audio with the new device and swap tracks live. */
  const switchMic = useCallback(async (deviceId: string) => {
    setPrefs((p) => ({ ...p, micId: deviceId }));
    try {
      const p = prefsRef.current;
      const newStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: { exact: deviceId },
          noiseSuppression: p.noiseSuppression,
          echoCancellation: p.echoCancellation,
          autoGainControl: p.autoGain,
        },
      });
      const newTrack = newStream.getAudioTracks()[0];
      const oldTrack = localStreamRef.current?.getAudioTracks()[0];
      if (oldTrack) {
        oldTrack.stop();
        localStreamRef.current?.removeTrack(oldTrack);
      }
      localStreamRef.current?.addTrack(newTrack);
      const senders = [
        ...(pcRef.current ? pcRef.current.getSenders() : []),
        ...[...groupPeersRef.current.values()].flatMap((pc) => pc.getSenders()),
      ];
      const audioSender = senders.find((s) => s.track?.kind === 'audio' || (!s.track && s.track === null));
      const target = senders.find((s) => s.track?.kind === 'audio');
      if (target) await target.replaceTrack(newTrack);
      else if (pcRef.current) pcRef.current.addTrack(newTrack, localStreamRef.current!);
      void audioSender;
      setMuted(false);
    } catch { setError(t('call.micSwitchFailed')); setTimeout(() => setError(null), 2500); }
  }, [t]);

  /** Toggle noise suppression / echo cancellation: renegotiate mic constraints. */
  const toggleProcessing = useCallback(async (key: 'noiseSuppression' | 'echoCancellation' | 'autoGain') => {
    setPrefs((p) => {
      const next = { ...p, [key]: !p[key] };
      prefsRef.current = next;
      return next;
    });
    // Re-acquire the mic with new constraints (only affects mic, keeps camera).
    try {
      const p = prefsRef.current;
      const fresh = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: p.micId ? { exact: p.micId } : undefined,
          noiseSuppression: p.noiseSuppression,
          echoCancellation: p.echoCancellation,
          autoGainControl: p.autoGain,
        },
      });
      const newTrack = fresh.getAudioTracks()[0];
      const oldTrack = localStreamRef.current?.getAudioTracks()[0];
      if (oldTrack) {
        oldTrack.stop();
        localStreamRef.current?.removeTrack(oldTrack);
      }
      localStreamRef.current?.addTrack(newTrack);
      const senders = [
        ...(pcRef.current ? pcRef.current.getSenders() : []),
        ...[...groupPeersRef.current.values()].flatMap((pc) => pc.getSenders()),
      ];
      const target = senders.find((s) => s.track?.kind === 'audio');
      if (target) await target.replaceTrack(newTrack);
    } catch { /* keep old track */ }
  }, []);

  const switchSpeaker = useCallback(async (deviceId: string) => {
    setPrefs((p) => ({ ...p, outputId: deviceId }));
    await applyOutputDevice(audioRef.current, deviceId);
  }, []);

  const formatTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-black/95 backdrop-blur-md safe-area-inset">
      <audio ref={audioRef} autoPlay />
      {/* Video layer */}
      {(cameraOn || remoteVideoOn) && (
        <div className="absolute inset-0 flex items-center justify-center">
          <video ref={remoteVideoRef} autoPlay playsInline className="max-w-full max-h-full object-contain" />
        </div>
      )}
      {cameraOn && (
        <video
          ref={localVideoRef}
          autoPlay playsInline muted
          className="absolute top-[max(1rem,env(safe-area-inset-top))] right-3 w-24 h-36 sm:w-40 sm:h-60 object-cover rounded-2xl border border-white/20 shadow-2xl z-10 bg-black"
        />
      )}

      {/* Header (video mode) */}
      {(cameraOn || remoteVideoOn) && (
        <div className="relative z-10 flex items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 bg-gradient-to-b from-black/80 to-transparent">
          <Avatar src={otherUser.avatar_url} username={otherUser.username} size="sm" frameStyle={otherUser.frame_style} />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-white truncate">{otherUser.display_name}</p>
            <p className="text-xs text-green-400">{formatTime(seconds)}</p>
          </div>
        </div>
      )}

      <div className="flex-1 flex items-center justify-center p-4 relative">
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

        {phase === 'connected' && !(cameraOn || remoteVideoOn) && (
          <div className="flex flex-col items-center animate-fade-in">
            {isGroup && groupPeers.length > 0 && (
              <div className="flex items-center gap-1.5 text-xs text-gray-400 mb-3">
                <Users size={14} /> {t('call.groupCall', { count: groupPeers.length + 1 })}
              </div>
            )}
            <Avatar src={otherUser.avatar_url} username={otherUser.username} size="xl" frameStyle={otherUser.frame_style} />
            <p className="text-lg font-semibold text-white mt-4">{otherUser.display_name}</p>
            <p className="text-sm text-green-400 mt-1">{formatTime(seconds)}</p>
          </div>
        )}

        {phase === 'ended' && (
          <div className="flex flex-col items-center animate-fade-in">
            <Avatar src={otherUser.avatar_url} username={otherUser.username} size="xl" frameStyle={otherUser.frame_style} />
            <p className="text-lg font-semibold text-white mt-4">{otherUser.display_name}</p>
            <p className="text-sm text-gray-400 mt-1">{t('call.ended')}</p>
          </div>
        )}

        {error && <p className="text-sm text-red-400 absolute bottom-4 left-0 right-0 text-center">{error}</p>}
      </div>

      {/* Group peer video thumbnails */}
      {isGroup && groupPeers.length > 0 && (
        <div className="flex gap-2 overflow-x-auto px-3 pb-2">
          {groupPeers.map((peer) => (
            <div key={peer.id} className="flex flex-col items-center flex-shrink-0">
              <Avatar src={peer.avatar_url} username={peer.username} size="sm" frameStyle={peer.frame_style} />
              <span className="text-[10px] text-gray-400 mt-1 max-w-16 truncate">{peer.display_name}</span>
            </div>
          ))}
        </div>
      )}

      {/* Call controls */}
      {phase === 'connected' && (
        <div
          className="flex-shrink-0 flex items-center justify-center gap-3 sm:gap-5 px-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 flex-wrap"
        >
          <button
            onClick={toggleMute}
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center text-white transition-colors ${
              muted ? 'bg-gray-600' : 'bg-white/10 hover:bg-white/20'
            }`}
            aria-label={t('call.mute')}
          >
            {muted ? <MicOff size={20} /> : <Mic size={20} />}
          </button>
          <button
            onClick={toggleCamera}
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center text-white transition-colors ${
              cameraOn ? 'bg-brand-violet' : 'bg-white/10 hover:bg-white/20'
            }`}
            aria-label="Камера"
          >
            {cameraOn ? <Video size={20} /> : <VideoOff size={20} />}
          </button>
          <button
            onClick={openSettings}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
            aria-label="Настройки звонка"
          >
            <Settings size={20} />
          </button>
          <button
            onClick={upgradeToGroup}
            disabled={isGroup}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 flex items-center justify-center text-white transition-colors"
            aria-label="Пригласить в звонок"
          >
            <UserPlus size={20} />
          </button>
          <button
            onClick={() => endCall(true)}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center text-white transition-colors"
            aria-label={t('call.hangup')}
          >
            <PhoneOff size={20} />
          </button>
        </div>
      )}

      {/* Settings sheet */}
      {showSettings && (
        <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm animate-fade-in" onClick={() => setShowSettings(false)}>
          <div className="card w-full sm:max-w-md rounded-b-none sm:rounded-2xl p-5 max-h-[85dvh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Settings size={18} className="text-brand-violet" /> Настройки звонка
              </h2>
              <button onClick={() => setShowSettings(false)} className="text-gray-500 hover:text-white"><X size={20} /></button>
            </div>

            {/* Microphone */}
            <label className="block text-xs font-semibold text-gray-400 mb-1.5 flex items-center gap-1.5">
              <Mic size={12} /> Микрофон
            </label>
            <select
              value={prefs.micId ?? ''}
              onChange={(e) => switchMic(e.target.value)}
              className="input-field mb-4 text-sm"
            >
              <option value="">По умолчанию</option>
              {mics.map((m) => (
                <option key={m.deviceId} value={m.deviceId}>{m.label || `Микрофон ${m.deviceId.slice(0, 6)}`}</option>
              ))}
            </select>

            {/* Speaker / output */}
            <label className="block text-xs font-semibold text-gray-400 mb-1.5 flex items-center gap-1.5">
              <Volume2 size={12} /> Динамик
            </label>
            <select
              value={prefs.outputId ?? ''}
              onChange={(e) => switchSpeaker(e.target.value)}
              className="input-field mb-4 text-sm"
            >
              <option value="">По умолчанию</option>
              {speakers.map((s) => (
                <option key={s.deviceId} value={s.deviceId}>{s.label || `Динамик ${s.deviceId.slice(0, 6)}`}</option>
              ))}
            </select>

            {/* Processing toggles */}
            <div className="space-y-2">
              {([
                ['noiseSuppression', 'Шумоподавление', <Waves size={16} key="w" />],
                ['echoCancellation', 'Подавление эха', <Volume2 size={16} key="v" />],
                ['autoGain', 'Автоусиление громкости', <Waves size={16} key="a" />],
              ] as const).map(([key, label, icon]) => (
                <button
                  key={key}
                  onClick={() => toggleProcessing(key)}
                  className="w-full flex items-center gap-3 p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] transition-colors text-left"
                >
                  <span className="text-brand-violet">{icon}</span>
                  <span className="flex-1 text-sm text-white">{label}</span>
                  {prefs[key] && <Check size={16} className="text-green-400" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Invite people sheet (group calls) */}
      {showInvite && groupCallId && (
        <GroupInviteSheet
          callId={groupCallId}
          onClose={() => setShowInvite(false)}
          onInvited={(invited) => {
            setGroupPeers((prev) => {
              const known = new Set(prev.map((p) => p.id));
              return [...prev, ...invited.filter((p) => !known.has(p.id))];
            });
          }}
        />
      )}
    </div>
  );
}

// ─── Group invite sheet: pick friends, create a group room, signal them ──────
function GroupInviteSheet({ callId, onClose, onInvited }: {
  callId: string;
  onClose: () => void;
  onInvited: (invited: Profile[]) => void;
}) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [friends, setFriends] = useState<Profile[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [inviting, setInviting] = useState(false);

  useEffect(() => {
    if (user) getFriends(user.id).then(setFriends);
  }, [user]);

  const invite = async () => {
    if (!user || selected.size === 0) return;
    setInviting(true);
    const invitedProfiles: Profile[] = [];
    for (const friend of friends) {
      if (!selected.has(friend.id)) continue;
      await joinGroupCall(callId, friend.id);
      await sendGroupSignal(callId, user.id, 'invite', { from: user.id }, friend.id);
      // DM notification so the invitee sees the call
      const conv = await createConversation(friend.username);
      if (conv.conversationId) await sendGroupInvite(conv.conversationId, callId, friend.username);
      invitedProfiles.push(friend);
    }
    onInvited(invitedProfiles);
    setInviting(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm animate-fade-in" onClick={onClose}>
      <div className="card w-full sm:max-w-md rounded-b-none sm:rounded-2xl p-5 max-h-[85dvh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <UserPlus size={18} className="text-brand-violet" /> Пригласить в звонок
          </h2>
          <button onClick={onClose} className="text-gray-500 hover:text-white"><X size={20} /></button>
        </div>
        <div className="flex-1 overflow-y-auto space-y-1 min-h-0">
          {friends.length === 0 && <p className="text-sm text-gray-500 text-center py-6">{t('call.noFriends')}</p>}
          {friends.map((f) => (
            <button
              key={f.id}
              onClick={() => setSelected((prev) => {
                const next = new Set(prev);
                if (next.has(f.id)) next.delete(f.id); else next.add(f.id);
                return next;
              })}
              className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.06] text-left transition-colors"
            >
              <Avatar src={f.avatar_url} username={f.username} size="sm" frameStyle={f.frame_style} />
              <span className="flex-1 text-sm text-white truncate">{f.display_name}</span>
              {selected.has(f.id) && <Check size={16} className="text-green-400" />}
            </button>
          ))}
        </div>
        <button
          onClick={invite}
          disabled={selected.size === 0 || inviting}
          className="btn-primary w-full mt-4"
        >
          {inviting ? <Loader2 size={16} className="animate-spin" /> : null}
          Пригласить ({selected.size})
        </button>
      </div>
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
