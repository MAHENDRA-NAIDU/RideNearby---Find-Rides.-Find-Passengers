import React, { useState, useEffect, useRef } from 'react';
import { X, Send, ShieldCheck, User } from 'lucide-react';
import api from '../../services/api';
import { socketService, ChatMessagePayload } from '../../services/socketService';

interface RideChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  rideId: string;
  townId?: string;
  currentUserId: string;
  currentUserName: string;
  currentUserRole: 'PASSENGER' | 'DRIVER';
  otherPartyName: string;
  otherPartyRole: string;
  vehicleReg?: string;
}

export const RideChatModal: React.FC<RideChatModalProps> = ({
  isOpen,
  onClose,
  rideId,
  townId,
  currentUserId,
  currentUserName,
  currentUserRole,
  otherPartyName,
  otherPartyRole,
  vehicleReg,
}) => {
  const [messages, setMessages] = useState<ChatMessagePayload[]>([
    {
      id: 'welcome-1',
      rideId,
      senderId: 'system',
      senderName: 'RideNearby Transit',
      senderRole: 'DRIVER',
      text: `Chat started with ${otherPartyName} (${otherPartyRole}). Direct connection established.`,
      timestamp: new Date().toISOString(),
    },
  ]);
  const [inputVal, setInputVal] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !rideId) return;

    // Join the ride room for real-time messaging
    socketService.joinRide(rideId);

    // Load persisted message history from MongoDB
    api
      .get(`/rides/${encodeURIComponent(rideId)}/messages`)
      .then(({ data }) => {
        const history: ChatMessagePayload[] = data?.data?.messages || [];
        if (history.length > 0) {
          setMessages((prev) => {
            const systemWelcome = prev.filter((m) => m.id === 'welcome-1');
            const merged = [...systemWelcome, ...history];
            const unique = Array.from(new Map(merged.map((m) => [m.id, m])).values());
            return unique;
          });
        }
      })
      .catch(() => {
        // Ride may not have persisted messages yet
      });

    // Listen for incoming messages
    const unsubscribe = socketService.onChatMessage((msg) => {
      if (msg.rideId === rideId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
      }
    });

    return () => {
      unsubscribe();
    };
  }, [isOpen, rideId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  const handleSend = (textToSend?: string) => {
    const text = (textToSend || inputVal).trim();
    if (!text) return;

    const newMsg: ChatMessagePayload = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      rideId,
      senderId: currentUserId,
      senderName: currentUserName,
      senderRole: currentUserRole,
      text,
      timestamp: new Date().toISOString(),
    };

    // Optimistically add to UI
    setMessages((prev) => [...prev, newMsg]);
    setInputVal('');

    // Emit over WebSocket
    socketService.sendChatMessage({
      rideId,
      townId,
      text,
      senderId: currentUserId,
      senderName: currentUserName,
      senderRole: currentUserRole,
    });
  };

  const quickReplies =
    currentUserRole === 'PASSENGER'
      ? ["I'm at the pickup spot", 'Wait 2 minutes please', 'Where are you right now?', 'Cash / UPI meter fare ready']
      : ['On my way to you', 'Arrived at the location', 'Please wait 2 mins in traffic', 'Okay, see you soon!'];

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[1100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-forest-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full sm:max-w-md bg-cream-50 rounded-t-3xl sm:rounded-3xl border border-warmbrown-500/25 shadow-2xl flex flex-col h-[85vh] sm:h-[600px] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-forest-900 text-cream-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sage-500 text-forest-900 flex items-center justify-center font-bold shadow-sm">
              <User className="w-5 h-5 text-cream-100" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-serif text-base font-bold text-cream-100 leading-tight">
                  {otherPartyName}
                </h3>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              </div>
              <p className="text-xs text-cream-200/80">
                {otherPartyRole} {vehicleReg ? `· ${vehicleReg}` : ''}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-cream-200 hover:text-white hover:bg-forest-800 transition-colors"
            aria-label="Close Chat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Security badge */}
        <div className="flex items-center justify-center gap-1.5 px-4 py-1.5 bg-cream-200/70 border-b border-warmbrown-500/15 text-[11px] text-warmbrown-500 font-medium">
          <ShieldCheck className="w-3.5 h-3.5 text-sage-600" />
          <span>Direct Community Transit Chat • Encrypted Session</span>
        </div>

        {/* Messages List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F9F5EE]">
          {messages.map((m) => {
            const isMe = m.senderId === currentUserId;
            const isSystem = m.senderId === 'system';

            if (isSystem) {
              return (
                <div key={m.id} className="text-center my-2">
                  <span className="inline-block px-3 py-1 rounded-full bg-cream-200/80 text-[11px] text-warmbrown-500 font-medium border border-warmbrown-500/15">
                    {m.text}
                  </span>
                </div>
              );
            }

            return (
              <div
                key={m.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-1.5 mb-1 px-1">
                  <span className="text-[10px] font-semibold text-warmbrown-500">
                    {isMe ? 'You' : m.senderName}
                  </span>
                  <span className="text-[9px] text-warmbrown-500/70">
                    {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed shadow-sm ${
                    isMe
                      ? 'bg-forest-900 text-cream-100 rounded-br-sm'
                      : 'bg-white text-forest-900 border border-warmbrown-500/20 rounded-bl-sm'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* Quick Replies */}
        <div className="p-2 bg-cream-100 border-t border-warmbrown-500/15 overflow-x-auto flex gap-1.5 no-scrollbar">
          {quickReplies.map((qr) => (
            <button
              key={qr}
              onClick={() => handleSend(qr)}
              className="px-3 py-1.5 rounded-full bg-cream-200 hover:bg-cream-300 text-forest-900 text-[11px] font-medium whitespace-nowrap border border-warmbrown-500/20 transition-colors"
            >
              {qr}
            </button>
          ))}
        </div>

        {/* Input Bar */}
        <div className="p-3 bg-cream-50 border-t border-warmbrown-500/20 flex items-center gap-2">
          <input
            type="text"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder={`Message ${otherPartyName}...`}
            className="flex-1 px-4 py-2.5 rounded-xl bg-white border border-warmbrown-500/25 text-forest-900 text-xs sm:text-sm placeholder-warmbrown-500/60 focus:outline-none focus:ring-2 focus:ring-forest-900/30"
          />
          <button
            onClick={() => handleSend()}
            disabled={!inputVal.trim()}
            className="w-10 h-10 rounded-xl bg-forest-900 text-cream-100 flex items-center justify-center hover:bg-forest-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
            aria-label="Send Message"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default RideChatModal;
