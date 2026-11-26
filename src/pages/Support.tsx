import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';
import { supportAPI, SupportTicket } from '../utils/api';

const categoryOptions = [
  { value: 'billing', label: 'Top-up Failed' },
  { value: 'technical', label: 'Audio Won\'t Play' },
  { value: 'content_report', label: 'Report Content' },
  { value: 'other', label: 'Other Issue' },
];

const statusLabel = (status: SupportTicket['status']) => {
  switch (status) {
    case 'open':
      return 'Open';
    case 'in_progress':
      return 'In Progress';
    case 'resolved':
      return 'Resolved';
    case 'closed':
      return 'Closed';
    default:
      return status;
  }
};

const Support: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [ticketForm, setTicketForm] = useState({
    category: 'billing',
    subject: '',
    description: '',
    priority: 'normal' as SupportTicket['priority'],
  });
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    document.title = 'Help & Support - Quantummint Bookstore';
  }, []);

  useEffect(() => {
    if (user) {
      fetchTickets();
    }
  }, [user]);

  const fetchTickets = async () => {
    setLoading(true);
    try {
      const data = await supportAPI.getTickets();
      setTickets(data);
    } catch (error) {
      console.error('Failed to fetch tickets', error);
      toast.error('Unable to load your active conversations.');
    } finally {
      setLoading(false);
    }
  };

  const openChat = (ticketId: string) => {
    navigate(`/support/tickets/${ticketId}`);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setTicketForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error('Please sign in to start a new conversation.');
      return;
    }

    setCreating(true);
    try {
      const ticket = await supportAPI.createTicket({
        ...ticketForm,
        category: ticketForm.category as any,
        description: ticketForm.description,
      });
      toast.success('Support ticket created. Opening conversation...');
      setShowModal(false);
      setTicketForm({ category: 'billing', subject: '', description: '', priority: 'normal' });
      navigate(`/support/tickets/${ticket.id}`);
    } catch (error) {
      console.error('Failed to create ticket', error);
      toast.error('Could not open a new conversation. Please try again.');
    } finally {
      setCreating(false);
    }
  };

  const openTickets = tickets.filter((ticket) => ticket.status !== 'resolved' && ticket.status !== 'closed');
  const closedTickets = tickets.filter((ticket) => ticket.status === 'resolved' || ticket.status === 'closed');

  return (
    <div className="support-page">
      <div className="support-container">
        <div className="support-hero">
          <div>
            <h1>Help & Support</h1>
            <p className="subtitle">Get help fast with a modern chat-style support experience.</p>
          </div>
          <button className="create-ticket-btn" onClick={() => setShowModal(true)}>
            + Start New Conversation
          </button>
        </div>

        {!user && (
          <div className="auth-warning">
            Please sign in to view your active support conversations and start a new ticket.
          </div>
        )}

        <div className="ticket-list-shell">
          <div className="ticket-list-card">
            <h2>Active Conversations</h2>
            {loading ? (
              <div className="loading">Loading tickets…</div>
            ) : openTickets.length === 0 ? (
              <div className="empty-state">No active conversations yet. Start a new one above.</div>
            ) : (
              <div className="ticket-list">
                {openTickets.map((ticket) => (
                  <button
                    key={ticket.id}
                    type="button"
                    className="ticket-row"
                    onClick={() => openChat(ticket.id)}
                  >
                    <div>
                      <p className="ticket-subject">{ticket.subject}</p>
                      <p className="ticket-meta">{categoryOptions.find((opt) => opt.value === ticket.category)?.label || 'Support'} • {statusLabel(ticket.status)}</p>
                    </div>
                    <span>{new Date(ticket.updatedAt).toLocaleString()}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="ticket-list-card">
            <h2>Resolved Conversations</h2>
            {closedTickets.length === 0 ? (
              <div className="empty-state">No resolved conversations yet.</div>
            ) : (
              <div className="ticket-list">
                {closedTickets.map((ticket) => (
                  <button
                    key={ticket.id}
                    type="button"
                    className="ticket-row"
                    onClick={() => openChat(ticket.id)}
                  >
                    <div>
                      <p className="ticket-subject">{ticket.subject}</p>
                      <p className="ticket-meta">{categoryOptions.find((opt) => opt.value === ticket.category)?.label || 'Support'} • {statusLabel(ticket.status)}</p>
                    </div>
                    <span>{new Date(ticket.updatedAt).toLocaleString()}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {showModal && (
        <div className="modal-backdrop">
          <div className="modal-panel">
            <div className="modal-header">
              <div>
                <h3>New Support Conversation</h3>
                <p>Choose a category and briefly describe the issue.</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setShowModal(false)}>
                ×
              </button>
            </div>

            <form className="support-form" onSubmit={handleSubmit}>
              <label>
                Category
                <select name="category" value={ticketForm.category} onChange={handleChange}>
                  {categoryOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Subject
                <input
                  name="subject"
                  value={ticketForm.subject}
                  onChange={handleChange}
                  placeholder="Briefly describe your issue"
                  required
                />
              </label>

              <label>
                Message
                <textarea
                  name="description"
                  value={ticketForm.description}
                  onChange={handleChange}
                  rows={5}
                  placeholder="Tell us what happened and when..."
                  required
                />
              </label>

              <label>
                Priority
                <select name="priority" value={ticketForm.priority} onChange={handleChange}>
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </label>

              <button type="submit" className="submit-btn" disabled={creating}>
                {creating ? 'Opening...' : 'Create Conversation'}
              </button>
            </form>
          </div>
        </div>
      )}

      <style>{`
        .support-page {
          padding: 2rem;
          max-width: 1100px;
          margin: 0 auto;
        }

        .support-hero {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          margin-bottom: 2rem;
          flex-wrap: wrap;
        }

        .support-hero h1 {
          font-size: 2.75rem;
          margin: 0;
          color: var(--text);
        }

        .subtitle {
          margin: 0.75rem 0 0;
          color: var(--text-secondary);
          max-width: 640px;
        }

        .create-ticket-btn {
          background: #008080;
          color: white;
          border: none;
          border-radius: 999px;
          padding: 1rem 1.75rem;
          font-size: 1rem;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.2s ease;
        }

        .create-ticket-btn:hover {
          background: #00a3a3;
        }

        .auth-warning {
          margin-bottom: 1.5rem;
          padding: 1rem 1.25rem;
          border-radius: 16px;
          background: #f8fafc;
          color: #475569;
          border: 1px solid #e2e8f0;
        }

        .ticket-list-shell {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 1.5rem;
        }

        @media (max-width: 900px) {
          .ticket-list-shell {
            grid-template-columns: 1fr;
          }
        }

        .ticket-list-card {
          background: var(--bg-secondary);
          border: 1px solid var(--border);
          border-radius: 24px;
          padding: 1.5rem;
          min-height: 320px;
        }

        .ticket-list-card h2 {
          margin-top: 0;
        }

        .ticket-list {
          display: grid;
          gap: 0.75rem;
          margin-top: 1rem;
        }

        .ticket-row {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          padding: 1rem 1.25rem;
          border-radius: 18px;
          background: rgba(255,255,255,0.03);
          border: 1px solid rgba(148,163,184,0.15);
          color: inherit;
          text-align: left;
          cursor: pointer;
          transition: transform 0.15s ease, background 0.15s ease;
        }

        .ticket-row:hover {
          transform: translateY(-1px);
          background: rgba(255,255,255,0.06);
        }

        .ticket-subject {
          margin: 0;
          font-weight: 700;
          color: var(--text);
        }

        .ticket-meta {
          margin: 0.35rem 0 0;
          font-size: 0.95rem;
          color: var(--text-secondary);
        }

        .empty-state,
        .loading {
          color: var(--text-secondary);
          padding: 1rem;
          border-radius: 16px;
          background: rgba(148,163,184,0.08);
        }

        .modal-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.85);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 1.5rem;
          z-index: 50;
        }

        .modal-panel {
          width: min(700px, 100%);
          background: #0f172a;
          border: 1px solid rgba(148,163,184,0.2);
          border-radius: 24px;
          padding: 1.5rem;
          box-shadow: 0 30px 80px rgba(15, 23, 42, 0.55);
        }

        .modal-header {
          display: flex;
          justify-content: space-between;
          align-items: start;
          gap: 1rem;
          margin-bottom: 1.5rem;
        }

        .modal-header h3 {
          margin: 0;
          font-size: 1.5rem;
          color: #f8fafc;
        }

        .modal-header p {
          margin: 0.5rem 0 0;
          color: #bfdbfe;
        }

        .modal-close {
          background: transparent;
          border: none;
          color: #cbd5e1;
          font-size: 2rem;
          line-height: 1;
          cursor: pointer;
        }

        .support-form {
          display: grid;
          gap: 1rem;
        }

        .support-form label {
          display: grid;
          gap: 0.5rem;
          color: #cbd5e1;
          font-size: 0.95rem;
        }

        .support-form input,
        .support-form select,
        .support-form textarea {
          width: 100%;
          border-radius: 16px;
          border: 1px solid rgba(148,163,184,0.16);
          background: #020617;
          color: #e2e8f0;
          padding: 0.95rem 1rem;
          font-size: 0.96rem;
          outline: none;
        }

        .support-form textarea {
          min-height: 150px;
          resize: vertical;
        }

        .submit-btn {
          border: none;
          background: #008080;
          color: white;
          font-weight: 700;
          border-radius: 16px;
          padding: 1rem 1.25rem;
          cursor: pointer;
          transition: background 0.2s ease;
        }

        .submit-btn:disabled {
          background: #334155;
          cursor: not-allowed;
        }

        .submit-btn:hover:not(:disabled) {
          background: #00a3a3;
        }
      `}</style>
    </div>
  );
};

export default Support;
