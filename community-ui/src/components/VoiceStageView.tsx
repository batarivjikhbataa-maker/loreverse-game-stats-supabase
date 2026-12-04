import React from 'react';
import {
  HeadphoneOff,
  Headphones,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  Music,
  PhoneOff,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import { GENERATED_MEDIA } from '../data/seed';
import type { UserProfile, VoiceConnection } from '../types';
import { UserAvatar } from './UserAvatar';

interface VoiceStageViewProps {
  voice: VoiceConnection;
  participants: UserProfile[];
  currentUserId: string;
  speakingUserId: string | null;
  micMuted: boolean;
  deafened: boolean;
  onToggleMic: () => void;
  onToggleDeafen: () => void;
  onToggleVideo: () => void;
  onToggleScreenShare: () => void;
  onOpenSoundboard: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onDisconnect: () => void;
  onBackToChat: () => void;
}

export const VoiceStageView: React.FC<VoiceStageViewProps> = ({
  voice,
  participants,
  currentUserId,
  speakingUserId,
  micMuted,
  deafened,
  onToggleMic,
  onToggleDeafen,
  onToggleVideo,
  onToggleScreenShare,
  onOpenSoundboard,
  onDisconnect,
  onBackToChat,
}) => {
  return (
    <div className="flex-1 flex flex-col h-full min-w-0 bg-[#0d0e11] text-white">
      {/* Header */}
      <header className="h-12 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Volume2 className="w-5 h-5 text-[#23a55a] shrink-0" />
          <h1 className="font-display font-bold text-[15px] truncate">{voice.channelName}</h1>
          <span className="text-[12px] text-white/50 truncate hidden sm:inline">
            · {voice.serverName}
          </span>
        </div>
        <button
          type="button"
          onClick={onBackToChat}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-white/10 hover:bg-white/15 text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <MessageSquare className="w-4 h-4" />
          Чат руу буцах
        </button>
      </header>

      {/* Main Stage */}
      <div className="flex-1 p-5 flex flex-col items-center justify-center gap-4 overflow-y-auto dc-scroll min-h-0">
        {voice.screenSharing && (
          <div className="w-full max-w-3xl aspect-video rounded-xl overflow-hidden border border-white/15 relative bg-[#18191e] shrink-0">
            <img
              src={GENERATED_MEDIA.showcaseUiPreview}
              alt="Хуваалцсан дэлгэц"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
            <div className="absolute bottom-3 left-3.5 text-[12.5px] font-semibold text-white">
              Таны дэлгэц хуваалцаж байна · 1080p 60fps
            </div>
          </div>
        )}

        <div
          className={`grid gap-4 w-full max-w-4xl ${
            participants.length <= 2
              ? 'grid-cols-1 sm:grid-cols-2'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {participants.map((user) => {
            const isMe = user.id === currentUserId;
            const isSpeaking =
              speakingUserId === user.id && (!isMe || !micMuted);
            return (
              <div
                key={user.id}
                className={`relative aspect-video rounded-xl overflow-hidden flex items-center justify-center transition-all ${
                  isSpeaking
                    ? 'ring-2 ring-[#23a55a] shadow-[0_0_0_2px_rgba(35,165,90,0.25)]'
                    : 'border border-white/10'
                }`}
                style={{
                  background: `radial-gradient(circle at 30% 25%, ${user.avatarBg}55, #1b1d23 72%)`,
                }}
              >
                {isMe && voice.videoOn ? (
                  <>
                    <img
                      src={GENERATED_MEDIA.showcaseLofiStudy}
                      alt="Камер урьдчилан харах"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover opacity-85"
                    />
                    <div className="absolute inset-0 bg-black/20" />
                  </>
                ) : (
                  <UserAvatar user={user} size="xl" speaking={isSpeaking} />
                )}

                <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-md bg-black/60 text-[12.5px] font-semibold truncate">
                    {user.displayName} {isMe ? '(Та)' : ''}
                  </span>
                  {isMe && (micMuted || deafened) && (
                    <span className="w-7 h-7 rounded-full bg-[#f23f43] flex items-center justify-center shrink-0">
                      {deafened ? (
                        <HeadphoneOff className="w-3.5 h-3.5 text-white" />
                      ) : (
                        <MicOff className="w-3.5 h-3.5 text-white" />
                      )}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Floating Controls */}
      <div className="py-5 px-4 flex items-center justify-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onToggleVideo}
          title={voice.videoOn ? 'Камер унтраах' : 'Камер асаах'}
          className={`w-13 h-13 rounded-full flex items-center justify-center transition-colors ${
            voice.videoOn
              ? 'bg-white text-[#111214]'
              : 'bg-[#2b2d31] hover:bg-[#383a40] text-white'
          }`}
        >
          {voice.videoOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
        </button>
        <button
          type="button"
          onClick={onToggleScreenShare}
          title={voice.screenSharing ? 'Хуваалцахыг зогсоох' : 'Дэлгэц хуваалцах'}
          className={`w-13 h-13 rounded-full flex items-center justify-center transition-colors ${
            voice.screenSharing
              ? 'bg-[#23a55a] text-white'
              : 'bg-[#2b2d31] hover:bg-[#383a40] text-white'
          }`}
        >
          <MonitorUp className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={onToggleMic}
          title={micMuted ? 'Микрофон асаах' : 'Микрофон хаах'}
          className={`w-13 h-13 rounded-full flex items-center justify-center transition-colors ${
            micMuted
              ? 'bg-white text-[#111214]'
              : 'bg-[#2b2d31] hover:bg-[#383a40] text-white'
          }`}
        >
          {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>
        <button
          type="button"
          onClick={onToggleDeafen}
          title={deafened ? 'Чихэвч нээх' : 'Чихэвч хаах'}
          className={`w-13 h-13 rounded-full flex items-center justify-center transition-colors ${
            deafened
              ? 'bg-white text-[#111214]'
              : 'bg-[#2b2d31] hover:bg-[#383a40] text-white'
          }`}
        >
          {deafened ? <HeadphoneOff className="w-5 h-5" /> : <Headphones className="w-5 h-5" />}
        </button>
        <button
          type="button"
          onClick={onOpenSoundboard}
          title="Дууны самбар"
          className="w-13 h-13 rounded-full bg-[#2b2d31] hover:bg-[#383a40] text-white flex items-center justify-center transition-colors"
        >
          <Music className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={onDisconnect}
          title="Дуут өрөөнөөс гарах"
          className="w-13 h-13 rounded-full bg-[#f23f43] hover:bg-[#d83539] text-white flex items-center justify-center transition-colors"
        >
          <PhoneOff className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
