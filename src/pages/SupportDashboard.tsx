import { useState, useEffect } from 'react';
import { supportAPI, SupportStats, SupportTicket } from '../utils/api';
import { Loader2, Ticket, CheckCircle2, Zap, Star, LayoutGrid, Clock, Filter, Search, Wallet, Users, Copy, Share2, ArrowUpRight } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';

export function SupportDashboard() {
    const { user } = useAuth();
    const [stats, setStats] = useState<SupportStats | null>(null);
    const [tickets, setTickets] = useState<SupportTicket[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedTicket, setSelectedTicket] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'tickets' | 'wallet'>('tickets');

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        setLoading(true);
        try {
            const [statsData, ticketsData] = await Promise.all([
                supportAPI.getStats(),
                supportAPI.getTickets()
            ]);
            setStats(statsData);
            setTickets(ticketsData);
        } catch (error) {
            console.error('Failed to fetch support data:', error);
            toast.error('Failed to load support dashboard');
        } finally {
            setLoading(false);
        }
    };

    const handleUpdateStatus = async (ticketId: string, status: SupportTicket['status']) => {
        try {
            await supportAPI.updateTicket(ticketId, { status });
            toast.success(`Ticket status updated to ${status}`);
            fetchData();
        } catch (error) {
            toast.error('Failed to update ticket status');
        }
    };

    const getPriorityColor = (priority: string) => {
        switch (priority) {
            case 'high': return 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-400 border-red-200 dark:border-red-800';
            case 'normal': return 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-400 border-yellow-200 dark:border-yellow-800';
            case 'low': return 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-400 border-green-200 dark:border-green-800';
            case 'urgent': return 'bg-rose-100 dark:bg-rose-900/30 text-rose-800 dark:text-rose-400 border-rose-200 dark:border-rose-800';
            default: return 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-400 border-gray-200 dark:border-gray-600';
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'open': return 'bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-400 border-blue-200 dark:border-blue-800';
            case 'in_progress': return 'bg-purple-100 dark:bg-purple-900/30 text-purple-800 dark:text-purple-400 border-purple-200 dark:border-purple-800';
            case 'redirected': return 'bg-orange-100 dark:bg-orange-900/30 text-orange-800 dark:text-orange-400 border-orange-200 dark:border-orange-800';
            case 'resolved': return 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800';
            case 'closed': return 'bg-slate-100 dark:bg-slate-900/30 text-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700';
            default: return 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-400 border-gray-200 dark:border-gray-600';
        }
    };

    const getCategoryIcon = (category: string) => {
        switch (category) {
            case 'technical': return '💻';
            case 'billing': return '💰';
            case 'content_report': return '📚';
            case 'other': return '❓';
            default: return '❓';
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <Loader2 className="w-12 h-12 animate-spin text-purple-600" />
            </div>
        );
    }

    if (!stats) return null;

    const data = stats; // For compatibility with existing JSX structure if possible

    return (
        <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 py-8">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                    <div>
                        <h1 className="text-4xl font-bold text-gray-900 dark:text-white mb-2">
                            Support Dashboard
                        </h1>
                        <p className="text-gray-600 dark:text-gray-400">
                            Manage technical issues and assist users
                        </p>
                    </div>

                    <div className="flex bg-white dark:bg-gray-800 p-1 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700">
                        <button
                            onClick={() => setActiveTab('tickets')}
                            className={`flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold transition-all ${activeTab === 'tickets'
                                ? 'bg-purple-600 text-white shadow-md'
                                : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                                }`}
                        >
                            <Ticket size={18} />
                            Tickets
                        </button>
                        <button
                            onClick={() => setActiveTab('wallet')}
                            className={`flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold transition-all ${activeTab === 'wallet'
                                ? 'bg-purple-600 text-white shadow-md'
                                : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                                }`}
                        >
                            <Wallet size={18} />
                            Wallet & Referrals
                        </button>
                    </div>
                </div>

                {activeTab === 'tickets' ? (
                    <>
                        {/* Top Stats */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                            {/* Open Tickets */}
                            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
                                <div className="flex items-center justify-between mb-2">
                                    <h3 className="text-sm font-medium text-gray-600 dark:text-gray-400">Open Tickets</h3>
                                    <span className="text-2xl">🎫</span>
                                </div>
                                <div className="text-3xl font-bold text-red-600 dark:text-red-400">
                                    {data.openTickets}
                                </div>
                                <div className="text-sm text-gray-500 dark:text-gray-400">
                                    Needs attention
                                </div>
                            </div>

                            {/* Resolved Today */}
                            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
                                <div className="flex items-center justify-between mb-2">
                                    <h3 className="text-sm font-medium text-gray-600 dark:text-gray-400">Resolved Today</h3>
                                    <span className="text-2xl">✅</span>
                                </div>
                                <div className="text-3xl font-bold text-green-600 dark:text-green-400">
                                    {data.resolvedToday}
                                </div>
                                <div className="text-sm text-gray-500 dark:text-gray-400">
                                    Great work!
                                </div>
                            </div>

                            {/* Avg Response Time */}
                            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
                                <div className="flex items-center justify-between mb-2">
                                    <h3 className="text-sm font-medium text-gray-600 dark:text-gray-400">Avg Response</h3>
                                    <span className="text-2xl">⚡</span>
                                </div>
                                <div className="text-3xl font-bold text-blue-600 dark:text-blue-400">
                                    {data.avgResponseTime}
                                </div>
                                <div className="text-sm text-gray-500 dark:text-gray-400">
                                    Response time
                                </div>
                            </div>

                            {/* Satisfaction */}
                            <div className="bg-gradient-to-br from-purple-600 to-pink-600 rounded-lg shadow-lg p-6 text-white">
                                <div className="flex items-center justify-between mb-2">
                                    <h3 className="text-sm font-medium opacity-90">Satisfaction</h3>
                                    <span className="text-2xl">⭐</span>
                                </div>
                                <div className="text-3xl font-bold">
                                    {data.satisfaction}%
                                </div>
                                <div className="text-sm opacity-80">
                                    User rating
                                </div>
                            </div>
                        </div>

                        {/* Main Content Grid */}
                        <div className="grid lg:grid-cols-3 gap-6 mb-8">
                            {/* Ticket Queue */}
                            <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
                                <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-6">Ticket Queue</h2>
                                <div className="space-y-3">
                                    {tickets.map((ticket) => (
                                        <div
                                            key={ticket.id}
                                            className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors cursor-pointer"
                                            onClick={() => setSelectedTicket(ticket.id)}
                                        >
                                            <div className="flex items-start justify-between mb-2">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xl">{getCategoryIcon(ticket.category)}</span>
                                                    <div>
                                                        <div className="font-medium text-gray-900 dark:text-white">
                                                            {ticket.id} - {ticket.subject}
                                                        </div>
                                                        <div className="text-sm text-gray-600 dark:text-gray-400">
                                                            {ticket.userName}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="flex flex-col items-end gap-2">
                                                    <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getPriorityColor(ticket.priority)}`}>
                                                        {ticket.priority}
                                                    </span>
                                                    <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getStatusColor(ticket.status)}`}>
                                                        {ticket.status}
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                                                <span>{new Date(ticket.createdAt).toLocaleString()}</span>
                                                {ticket.note && (
                                                    <span className="text-orange-600 dark:text-orange-400">📝 {ticket.note}</span>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Category Stats */}
                            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
                                <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-6">By Category</h2>
                                <div className="space-y-4">
                                    {data.categoryStats.map((cat) => (
                                        <div key={cat.category}>
                                            <div className="flex justify-between mb-1">
                                                <span className="text-sm font-medium text-gray-900 dark:text-white">
                                                    {cat.category}
                                                </span>
                                                <span className="text-sm text-gray-600 dark:text-gray-400">
                                                    {cat.count}
                                                </span>
                                            </div>
                                            <div className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                                                Avg: {cat.avgTime}
                                            </div>
                                            <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                                                <div
                                                    className="h-full bg-gradient-to-r from-purple-500 to-pink-500"
                                                    style={{ width: `${(cat.count / 45) * 100}%` }}
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div className="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700">
                                    <div className="text-sm text-gray-600 dark:text-gray-400 mb-2">
                                        📚 Content issues are redirected to creators
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Recently Resolved */}
                        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
                            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-6">Recently Resolved</h2>
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead>
                                        <tr className="border-b border-gray-200 dark:border-gray-700">
                                            <th className="text-left py-3 px-4 text-sm font-medium text-gray-600 dark:text-gray-400">Ticket ID</th>
                                            <th className="text-left py-3 px-4 text-sm font-medium text-gray-600 dark:text-gray-400">User</th>
                                            <th className="text-left py-3 px-4 text-sm font-medium text-gray-600 dark:text-gray-400">Subject</th>
                                            <th className="text-left py-3 px-4 text-sm font-medium text-gray-600 dark:text-gray-400">Resolved By</th>
                                            <th className="text-left py-3 px-4 text-sm font-medium text-gray-600 dark:text-gray-400">Time</th>
                                            <th className="text-left py-3 px-4 text-sm font-medium text-gray-600 dark:text-gray-400">Rating</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {tickets.filter(t => t.status === 'resolved').map((ticket) => (
                                            <tr key={ticket.id} className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700/50">
                                                <td className="py-3 px-4 text-sm font-medium text-purple-600 dark:text-purple-400">{ticket.id}</td>
                                                <td className="py-3 px-4 text-sm text-gray-600 dark:text-gray-400">{ticket.userName}</td>
                                                <td className="py-3 px-4 text-sm text-gray-900 dark:text-white">{ticket.subject}</td>
                                                <td className="py-3 px-4 text-sm text-gray-600 dark:text-gray-400">Admin</td>
                                                <td className="py-3 px-4 text-sm text-gray-500 dark:text-gray-500">{new Date(ticket.updatedAt).toLocaleDateString()}</td>
                                                <td className="py-3 px-4 text-sm">
                                                    <div className="flex gap-0.5">
                                                        {[...Array(5)].map((_, i) => (
                                                            <span key={i} className={'text-amber-500'}>★</span>
                                                        ))}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </>
                ) : (
                    <div className="space-y-6 animate-in fade-in duration-500">
                        {/* Support Wallet Section */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            {/* Wallet Balance */}
                            <div className="md:col-span-2 bg-gradient-to-br from-purple-600 to-indigo-700 rounded-2xl shadow-xl p-8 text-white">
                                <div className="flex justify-between items-start mb-8">
                                    <div>
                                        <p className="text-purple-100 text-sm font-medium mb-1">Support Rewards Balance</p>
                                        <h3 className="text-5xl font-bold">SLE 450.00</h3>
                                    </div>
                                    <div className="p-3 bg-white/10 rounded-xl backdrop-blur-md">
                                        <Wallet size={32} />
                                    </div>
                                </div>
                                <div className="flex gap-4">
                                    <button className="flex-1 bg-white text-purple-700 py-3 rounded-xl font-bold hover:bg-purple-50 transition-colors flex items-center justify-center gap-2">
                                        Withdraw to Mobile Money
                                        <ArrowUpRight size={18} />
                                    </button>
                                    <button className="px-6 py-3 bg-white/10 hover:bg-white/20 rounded-xl font-bold transition-colors border border-white/20">
                                        History
                                    </button>
                                </div>
                            </div>

                            {/* Referral Code Card */}
                            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-md border border-gray-200 dark:border-gray-700 p-8">
                                <div className="flex items-center gap-3 mb-6">
                                    <div className="p-2 bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 rounded-lg">
                                        <Users size={20} />
                                    </div>
                                    <h3 className="font-bold text-gray-900 dark:text-white">Your Referral Code</h3>
                                </div>
                                <div className="p-4 bg-gray-50 dark:bg-gray-900 rounded-xl border-2 border-dashed border-gray-200 dark:border-gray-700 flex items-center justify-between group mb-4">
                                    <span className="font-mono text-xl font-bold text-gray-700 dark:text-gray-300 tracking-wider uppercase">
                                        {user?.referralCode || 'SUPPORT-CODE'}
                                    </span>
                                    <button 
                                        onClick={() => {
                                            navigator.clipboard.writeText(user?.referralCode || '');
                                            toast.success('Code copied to clipboard!');
                                        }}
                                        className="p-2 hover:bg-gray-200 dark:hover:bg-gray-800 rounded-lg transition-colors text-gray-500"
                                    >
                                        <Copy size={18} />
                                    </button>
                                </div>
                                <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
                                    Share this code with friends. You earn <span className="text-purple-600 dark:text-purple-400 font-bold">5 SLE</span> for every person who signs up and tops up their wallet.
                                </p>
                                <button className="w-full flex items-center justify-center gap-2 py-3 border-2 border-purple-600 text-purple-600 dark:text-purple-400 rounded-xl font-bold hover:bg-purple-50 dark:hover:bg-purple-900/20 transition-all">
                                    <Share2 size={18} />
                                    Share Invitation
                                </button>
                            </div>
                        </div>

                        {/* Referral Stats */}
                        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-md p-8">
                            <h3 className="text-xl font-bold mb-6">Referral Performance</h3>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
                                <div className="text-center">
                                    <p className="text-gray-500 text-sm mb-1">Total Invited</p>
                                    <p className="text-3xl font-bold text-gray-900 dark:text-white">24</p>
                                </div>
                                <div className="text-center">
                                    <p className="text-gray-500 text-sm mb-1">Completed (Paid)</p>
                                    <p className="text-3xl font-bold text-green-600">18</p>
                                </div>
                                <div className="text-center">
                                    <p className="text-gray-500 text-sm mb-1">Pending</p>
                                    <p className="text-3xl font-bold text-orange-500">6</p>
                                </div>
                                <div className="text-center">
                                    <p className="text-gray-500 text-sm mb-1">Conversion Rate</p>
                                    <p className="text-3xl font-bold text-purple-600">75%</p>
                                </div>
                            </div>
                        </div>

                        {/* Recent Referrals Table */}
                        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-md overflow-hidden">
                            <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                                <h3 className="text-xl font-bold">Recent Referrals</h3>
                                <button className="text-purple-600 font-medium text-sm hover:underline">View All</button>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left">
                                    <thead className="bg-gray-50 dark:bg-gray-900/50">
                                        <tr>
                                            <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">User</th>
                                            <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Date Joined</th>
                                            <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
                                            <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Reward</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                        {[1, 2, 3].map((i) => (
                                            <tr key={i} className="hover:bg-gray-50 dark:hover:bg-gray-900/30 transition-colors">
                                                <td className="px-6 py-4 flex items-center gap-3">
                                                    <div className="w-8 h-8 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-xs">
                                                        JD
                                                    </div>
                                                    <span className="font-medium">John Doe {i}</span>
                                                </td>
                                                <td className="px-6 py-4 text-sm text-gray-500">May {10+i}, 2024</td>
                                                <td className="px-6 py-4">
                                                    <span className="px-2 py-1 rounded-full bg-green-100 text-green-700 text-[10px] font-bold uppercase tracking-wider">
                                                        Completed
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 font-bold text-gray-900 dark:text-white">5.00 SLE</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

export default SupportDashboard;
