import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, Shield, Loader2 } from 'lucide-react';
import { getPrivacyPolicy } from '@/lib/api';

interface PrivacyPolicyPageProps {
  navigate: (path: string) => void;
}

export function PrivacyPolicyPage({ navigate }: PrivacyPolicyPageProps) {
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const text = await getPrivacyPolicy();
    setContent(text);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="min-h-screen flex flex-col bg-[#0a0a0f] text-white">
      <div className="flex items-center gap-3 p-4 border-b border-white/[0.06]">
        <button onClick={() => navigate('/home')} className="p-1.5 rounded-lg hover:bg-white/10 transition-colors">
          <ArrowLeft size={20} />
        </button>
        <Shield size={20} className="text-brand-violet" />
        <h1 className="text-lg font-bold">Политика конфиденциальности</h1>
      </div>
      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 size={24} className="animate-spin text-brand-violet" />
          </div>
        ) : content.trim() ? (
          <div className="prose prose-invert max-w-none">
            <p className="text-sm text-gray-300 leading-relaxed whitespace-pre-wrap break-words">{content}</p>
          </div>
        ) : (
          <div className="text-center py-16">
            <Shield size={48} className="text-gray-600 mx-auto mb-4" />
            <p className="text-gray-500 text-sm">Политика конфиденциальности пока не опубликована.</p>
          </div>
        )}
      </div>
    </div>
  );
}
