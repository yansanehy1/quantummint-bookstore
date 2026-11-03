import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { supportAPI, SupportMessage, SupportTicketDetail } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';

const SupportChat: React.FC = () => {
    const { ticketId } = useParams<{ ticketId: string }>();
    const navigate = useNavigate();
    const { user } = useAuth();
    const [ticket, setTicket] = useState<SupportTicketDetail | null>(null);
    const [messages, setMessages] = useState<SupportMessage[]>([]);
    const [messageText, setMessageText] = useState('');
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);

    useEffect(() => {
        if (!ticketId) return;
        loadTicket();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ticketId]);

    const loadTicket = async () => {
        if (!ticketId) return;
        setLoading(true);
        try {
            const ticketDetail = await supportAPI.getTicket(ticketId);
            setTicket(ticketDetail);
            setMessages(
                (ticketDetail.Messages || []).map((message) => ({
                    ...message,
                    senderName: message.senderName || 'Support'
                }))
            );
        } catch (error) {
            console.error('Failed to load ticket:', error);
            toast.error('Could not load support conversation.');
        } finally {
            setLoading(false);
        }
    };

    const handleSendMessage = async () => {
        if (!ticket || !messageText.trim()) return;
        if (ticket.status === 'resolved' || ticket.status === 'closed') return;

        setSending(true);
        try {
            await supportAPI.replyTicket(ticket.id, messageText.trim());
            setMessageText('');
            await loadTicket();
        } catch (error) {
            console.error('Failed to send message:', error);
            toast.error('Unable to send your message. Please try again.');
        } finally {
            setSending(false);
        }
    };

    const isResolved = ticket?.status === 'resolved' || ticket?.status === 'closed';
    const userId = user?.id;

    return (
        <div className="support-chat-page">
            <div className="chat-shell">
                <div className="chat-header">
                    <button type="button" className="back-button" onClick={() => navigate('/support')}>
                        ← Back to Help & Support
                    </button>
                    <div>
                        <h1>{ticket?.subject || 'Support Conversation'}</h1>
                        {ticket && (
                            <div className="ticket-meta">
                                <span>Ticket #{ticket.id.slice(0, 8)}</span>
                                <span className={`status-badge ${ticket.status.replace('_', '-')}`}>
                                    {ticket.status.replace('_', ' ').toUpperCase()}
                                </span>
                            </div>
                        )}
                    </div>
                </div>

                <div className="chat-body">
                    {loading ? (
                        <div className="loader">Loading conversation…</div>
                    ) : ticket ? (
                        <div className="messages-list">
                            {messages.length === 0 ? (
                                <div className="empty-state">No messages yet. Start the conversation below.</div>
                            ) : (
                                messages.map((msg) => {
                                    const isUser = msg.senderId === userId;
                                    return (
                                        <div key={msg.id} className={`message-row ${isUser ? 'user' : 'support'}`}>
                                            <div className="message-bubble">
                                                <div className="message-text">{msg.message}</div>
                                                <div className="message-footer">
                                                    <span>{isUser ? 'You' : msg.senderName || 'Support'}</span>
                                                    <span>{new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    ) : (
                        <div className="empty-state">Ticket not found or you do not have access to this conversation.</div>
                    )}
                </div>

                <div className="chat-input-container">
                    <textarea
                        value={messageText}
                        onChange={(e) => setMessageText(e.target.value)}
                        placeholder={isResolved ? 'This ticket has been resolved.' : 'Type a message...'}
                        disabled={isResolved || !ticket}
                    />
                    <button
                        type="button"
                        onClick={handleSendMessage}
                        disabled={isResolved || !ticket || !messageText.trim() || sending}
                        className="send-button"
                    >
                        Send
                    </button>
                </div>
            </div>

            <style>{`
                .support-chat-page {
                    min-height: 100vh;
                    background: linear-gradient(180deg, #050505 0%, #111111 45%, #111111 100%);
                    color: white;
                    padding: 1.5rem;
                }

                .chat-shell {
                    max-width: 900px;
                    margin: 0 auto;
                    background: #0a0a0a;
                    border: 1px solid #222;
                    border-radius: 24px;
                    overflow: hidden;
                    display: flex;
                    flex-direction: column;
                    min-height: calc(100vh - 3rem);
                }

                .chat-header {
                    background: #111111;
                    border-bottom: 1px solid #222;
                    padding: 1.5rem 1.75rem;
                    display: flex;
                    gap: 1rem;
                    flex-direction: column;
                }

                .back-button {
                    background: transparent;
                    border: 1px solid rgba(255,255,255,0.12);
                    color: #bfc3c7;
                    padding: 0.7rem 1rem;
                    border-radius: 999px;
                    cursor: pointer;
                    transition: background 0.2s ease;
                }

                .back-button:hover {
                    background: rgba(255,255,255,0.05);
                }

                .chat-header h1 {
                    margin: 0.75rem 0 0.25rem;
                    font-size: 1.75rem;
                    line-height: 1.2;
                }

                .ticket-meta {
                    display: flex;
                    gap: 1rem;
                    align-items: center;
                    flex-wrap: wrap;
                    color: #9ca3af;
                    font-size: 0.95rem;
                }

                .status-badge {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.5rem;
                    padding: 0.35rem 0.75rem;
                    border-radius: 999px;
                    font-size: 0.8rem;
                    font-weight: 700;
                    text-transform: uppercase;
                }

                .status-badge.open,
                .status-badge.in-progress {
                    background: rgba(0, 128, 128, 0.15);
                    color: #4ade80;
                }

                .status-badge.resolved,
                .status-badge.closed {
                    background: rgba(16, 185, 129, 0.15);
                    color: #34d399;
                }

                .chat-body {
                    flex: 1;
                    padding: 1.5rem;
                    overflow-y: auto;
                }

                .loader,
                .empty-state {
                    padding: 2rem;
                    text-align: center;
                    color: #cbd5e1;
                }

                .messages-list {
                    display: flex;
                    flex-direction: column;
                    gap: 1rem;
                }

                .message-row {
                    display: flex;
                }

                .message-row.user {
                    justify-content: flex-end;
                }

                .message-bubble {
                    max-width: 78%;
                    padding: 1rem 1.15rem;
                    border-radius: 24px;
                    background: rgba(0, 128, 128, 0.95);
                    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.18);
                    color: white;
                    position: relative;
                }

                .message-row.support .message-bubble {
                    background: #202020;
                }

                .message-text {
                    line-height: 1.6;
                    white-space: pre-wrap;
                }

                .message-footer {
                    display: flex;
                    justify-content: space-between;
                    margin-top: 0.85rem;
                    font-size: 0.78rem;
                    opacity: 0.75;
                    color: #d1d5db;
                }

                .chat-input-container {
                    border-top: 1px solid #222;
                    background: #111111;
                    padding: 1rem 1.25rem 1.25rem;
                    display: grid;
                    grid-template-columns: 1fr auto;
                    gap: 0.75rem;
                }

                .chat-input-container textarea {
                    width: 100%;
                    min-height: 80px;
                    resize: vertical;
                    padding: 1rem;
                    background: #0f172a;
                    border: 1px solid #334155;
                    border-radius: 18px;
                    color: white;
                    font-size: 1rem;
                    outline: none;
                }

                .send-button {
                    background: #008080;
                    border: none;
                    color: white;
                    border-radius: 18px;
                    padding: 0 1.5rem;
                    min-width: 140px;
                    font-weight: 700;
                    cursor: pointer;
                    transition: background 0.2s ease;
                }

                .send-button:disabled {
                    background: #444;
                    cursor: not-allowed;
                }

                .send-button:hover:not(:disabled) {
                    background: #00a3a3;
                }

                @media (max-width: 768px) {
                    .chat-shell {
                        border-radius: 16px;
                    }

                    .chat-input-container {
                        grid-template-columns: 1fr;
                    }
                }
            `}</style>
        </div>
    );
};

export default SupportChat;
