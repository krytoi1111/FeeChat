import { useState, useRef, type KeyboardEvent } from 'react';
import { ImagePlus, X, Loader2, Mic, Video } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { createPost, uploadPostImage, uploadPostAudio, uploadPostVideo } from '@/lib/api';
import { compressImage, validateImageFile } from '@/lib/image';
import { Avatar } from './ui';
import { VoiceRecorder, AudioPlayer } from './VoiceRecorder';
import type { Post } from '@/lib/types';

const MAX_CHARS = 500;
const MAX_PHOTOS = 40;

interface PostComposerProps {
  onPosted: (post: Post) => void;
  placeholder?: string;
}

export function PostComposer({ onPosted, placeholder }: PostComposerProps) {
  const { profile } = useAuth();
  const { t } = useI18n();
  const [content, setContent] = useState('');
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioObjectUrl, setAudioObjectUrl] = useState<string | null>(null);
  const [showRecorder, setShowRecorder] = useState(false);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreview, setVideoPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  if (!profile) return null;

  if (profile.muted) {
    return (
      <div className="card p-4">
        <p className="text-sm text-gray-500 text-center">{t('feed.composerMuted')}</p>
      </div>
    );
  }

  const handleSelectImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    const remaining = MAX_PHOTOS - imageFiles.length;
    if (remaining <= 0) {
      setError(`Максимум ${MAX_PHOTOS} фото`);
      return;
    }
    const toAdd = files.slice(0, remaining);
    const validFiles: File[] = [];
    const validPreviews: string[] = [];
    for (const file of toAdd) {
      const err = validateImageFile(file, t);
      if (err) { setError(err); continue; }
      validFiles.push(file);
      const reader = new FileReader();
      reader.onload = (ev) => {
        validPreviews.push(ev.target?.result as string);
        if (validPreviews.length === validFiles.length) {
          setImageFiles((prev) => [...prev, ...validFiles]);
          setImagePreviews((prev) => [...prev, ...validPreviews]);
        }
      };
      reader.readAsDataURL(file);
    }
    setError(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const removeImage = (index: number) => {
    setImageFiles((prev) => prev.filter((_, i) => i !== index));
    setImagePreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSelectVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('video/')) { setError(t('feed.errVideoFormat')); return; }
    if (file.size > 100 * 1024 * 1024) { setError(t('feed.errVideoSize')); return; }
    setError(null);
    setVideoFile(file);
    setVideoPreview(URL.createObjectURL(file));
    if (videoRef.current) videoRef.current.value = '';
  };

  const removeVideo = () => {
    if (videoPreview) URL.revokeObjectURL(videoPreview);
    setVideoFile(null);
    setVideoPreview(null);
  };

  const startRecording = () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(t('feed.voiceNotSupported'));
      return;
    }
    setError(null);
    if (audioObjectUrl) { URL.revokeObjectURL(audioObjectUrl); setAudioObjectUrl(null); setAudioBlob(null); setAudioDuration(0); }
    setShowRecorder(true);
  };

  const handleVoiceReady = (blob: Blob, duration: number) => {
    if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
    const url = URL.createObjectURL(blob);
    setAudioBlob(blob);
    setAudioDuration(duration);
    setAudioObjectUrl(url);
    setShowRecorder(false);
  };

  const removeVoice = () => {
    if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
    setAudioBlob(null);
    setAudioDuration(0);
    setAudioObjectUrl(null);
  };

  const autoGrow = () => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 300)}px`;
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
  };

  const canPost = (content.trim().length > 0 || !!audioBlob || imageFiles.length > 0 || !!videoFile) && !submitting;

  const submit = async () => {
    if (!canPost) return;
    setSubmitting(true);
    setError(null);
    try {
      let imageUrl: string | null = null;
      let audioUrl: string | null = null;
      let videoUrl: string | null = null;
      const uploadedImageUrls: string[] = [];

      if (imageFiles.length > 0) {
        for (const file of imageFiles) {
          const blob = await compressImage(file);
          const url = await uploadPostImage(profile.id, blob);
          if (url) uploadedImageUrls.push(url);
        }
        if (uploadedImageUrls.length === 0) {
          setError(t('feed.errCreatePost'));
          setSubmitting(false);
          return;
        }
        // Keep first image in image_url for backward compat
        imageUrl = uploadedImageUrls[0];
      }
      if (audioBlob) {
        audioUrl = await uploadPostAudio(profile.id, audioBlob);
        if (!audioUrl) { setError(t('feed.voiceError')); setSubmitting(false); return; }
      }
      if (videoFile) {
        videoUrl = await uploadPostVideo(profile.id, videoFile);
        if (!videoUrl) { setError(t('feed.errCreatePost')); setSubmitting(false); return; }
      }

      const post = await createPost(
        profile.id,
        content,
        imageUrl,
        profile.id,
        audioUrl,
        Math.round(audioDuration),
        uploadedImageUrls.length > 1 ? uploadedImageUrls : undefined,
        videoUrl,
      );
      if (post) {
        onPosted(post);
        setContent('');
        setImageFiles([]);
        setImagePreviews([]);
        removeVoice();
        removeVideo();
        setShowRecorder(false);
        if (textareaRef.current) textareaRef.current.style.height = 'auto';
      } else {
        setError(t('feed.errCreatePost'));
      }
    } catch {
      setError(t('feed.errGeneric'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="card p-4">
      <div className="flex gap-3">
        <Avatar src={profile.avatar_url} username={profile.username} size="md" frameStyle={profile.frame_style} />
        <div className="flex-1 min-w-0">
          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => { setContent(e.target.value); autoGrow(); }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder ?? t('feed.composerPlaceholder')}
            rows={2}
            className="w-full bg-transparent text-white placeholder-gray-500 text-sm resize-none outline-none leading-relaxed"
            maxLength={MAX_CHARS}
          />

          {/* Image previews */}
          {imagePreviews.length > 0 && (
            <div className="mt-2 grid grid-cols-3 sm:grid-cols-4 gap-1.5">
              {imagePreviews.map((src, i) => (
                <div key={i} className="relative aspect-square rounded-lg overflow-hidden bg-black/20">
                  <img src={src} alt={`preview ${i + 1}`} className="w-full h-full object-cover" />
                  <button
                    onClick={() => removeImage(i)}
                    className="absolute top-1 right-1 p-1 rounded-lg bg-black/60 hover:bg-black/80 transition-colors"
                  >
                    <X size={14} className="text-white" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Video preview */}
          {videoPreview && (
            <div className="mt-2 relative rounded-lg overflow-hidden bg-black/20">
              <video src={videoPreview} controls className="w-full max-h-[300px]" />
              <button
                onClick={removeVideo}
                className="absolute top-2 right-2 p-1 rounded-lg bg-black/60 hover:bg-black/80 transition-colors"
              >
                <X size={14} className="text-white" />
              </button>
            </div>
          )}

          {/* Voice recorder */}
          {showRecorder && (
            <div className="mt-2">
              <VoiceRecorder onSend={handleVoiceReady} onCancel={() => setShowRecorder(false)} />
            </div>
          )}

          {/* Voice preview (recorded, not yet submitted) */}
          {audioObjectUrl && !showRecorder && (
            <div className="mt-2 relative">
              <AudioPlayer audioUrl={audioObjectUrl} duration={audioDuration} />
              <button
                onClick={removeVoice}
                className="absolute top-2 right-2 p-1 rounded-lg bg-black/40 hover:bg-black/60 transition-colors text-gray-400 hover:text-red-400"
                title={t('feed.removeVoice')}
              >
                <X size={14} />
              </button>
            </div>
          )}

          {error && <p className="text-red-400 text-xs mt-2">{error}</p>}

          <div className="flex items-center justify-between mt-3 pt-3 border-t border-white/[0.06]">
            <div className="flex items-center gap-1">
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/jpg,image/webp" multiple onChange={handleSelectImages} className="hidden" />
              <input ref={videoRef} type="file" accept="video/mp4,video/webm,video/quicktime" onChange={handleSelectVideo} className="hidden" />
              <button
                onClick={() => fileRef.current?.click()}
                disabled={submitting || imageFiles.length >= MAX_PHOTOS}
                className="p-2 rounded-lg text-gray-400 hover:text-brand-violet hover:bg-brand-violet/10 transition-all disabled:opacity-50"
                title={t('feed.attachImage')}
              >
                <ImagePlus size={18} />
              </button>
              {imageFiles.length > 0 && (
                <span className="text-xs text-gray-500 tabular-nums ml-0.5">
                  {imageFiles.length}/{MAX_PHOTOS}
                </span>
              )}
              {!audioBlob && !showRecorder && (
                <button
                  onClick={startRecording}
                  disabled={submitting}
                  className="p-2 rounded-lg text-gray-400 hover:text-brand-violet hover:bg-brand-violet/10 transition-all disabled:opacity-50"
                  title={t('feed.recordVoice')}
                >
                  <Mic size={18} />
                </button>
              )}
              {!videoFile && (
                <button
                  onClick={() => videoRef.current?.click()}
                  disabled={submitting}
                  className="p-2 rounded-lg text-gray-400 hover:text-brand-violet hover:bg-brand-violet/10 transition-all disabled:opacity-50"
                  title={t('feed.attachVideo')}
                >
                  <Video size={18} />
                </button>
              )}
              <span className={`text-xs tabular-nums ml-1 ${content.length >= MAX_CHARS ? 'text-red-400' : content.length >= MAX_CHARS * 0.85 ? 'text-yellow-400' : 'text-gray-500'}`}>
                {content.length}/{MAX_CHARS}
              </span>
            </div>
            <button
              onClick={submit}
              disabled={!canPost}
              className="btn-primary"
            >
              {submitting ? <Loader2 size={16} className="animate-spin" /> : t('feed.post')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
