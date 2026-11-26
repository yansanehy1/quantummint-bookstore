
import React, { useState, useEffect } from 'react';
import { adminAPI } from '../utils/api';
import { User } from '../types/types';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Search, Filter, Ban, CheckCircle, Mail, Shield, Loader2, X, UserPlus, Download } from 'lucide-react';
import { toast } from 'sonner';

export const ManageUsers: React.FC = () => {
    const [users, setUsers] = useState<User[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [filterRole, setFilterRole] = useState<'ALL' | 'learner' | 'seller' | 'admin'>('ALL');
    const [adjustTarget, setAdjustTarget] = useState<User | null>(null);
    const [adjustAmount, setAdjustAmount] = useState('');
    const [adjustCurrency, setAdjustCurrency] = useState<'SLL' | 'USD'>('SLL');
    const [showAddModal, setShowAddModal] = useState(false);
    const [newUser, setNewUser] = useState<{ name: string; email: string; role: 'learner' | 'seller' | 'admin' }>({
        name: '',
        email: '',
        role: 'learner',
    });

    useEffect(() => {
        fetchUsers();
    }, []);

    const fetchUsers = async () => {
        setIsLoading(true);
        try {
            const data = await adminAPI.getAllUsers();
            setUsers(data);
        } catch (error) {
            console.error('Failed to fetch users:', error);
            toast.error('Failed to load users');
        } finally {
            setIsLoading(false);
        }
    };

    const filteredUsers = users.filter(user => {
        const matchesSearch = (user.name || '').toLowerCase().includes(search.toLowerCase()) ||
            (user.email || '').toLowerCase().includes(search.toLowerCase());
        const matchesRole = filterRole === 'ALL' || (user.role || '').toLowerCase() === filterRole;
        return matchesSearch && matchesRole;
    });

    const handleRoleChange = async (userId: string, newRole: string) => {
        try {
            await adminAPI.updateUserRole({ userId, role: newRole });
            toast.success('User role updated successfully');
            fetchUsers();
        } catch (error) {
            toast.error('Failed to update user role');
        }
    };

    const handleBalanceAdjustSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!adjustTarget) return;
        const amount = parseFloat(adjustAmount);
        if (isNaN(amount) || amount === 0) {
            toast.error('Please enter a valid non-zero amount.');
            return;
        }

        try {
            await adminAPI.adjustUserBalance({
                userId: adjustTarget.id,
                amount,
                currency: adjustCurrency,
                description: 'Admin manual adjustment'
            });
            toast.success(`Adjusted ${adjustTarget.name}'s balance by ${adjustCurrency} ${amount}`);
            setAdjustTarget(null);
            setAdjustAmount('');
            fetchUsers();
        } catch (error) {
            toast.error('Failed to adjust balance');
        }
    };

    const handleExportCsv = () => {
        const headers = ['ID', 'Name', 'Email', 'Role', 'Status', 'SLL Balance', 'USD Balance'];
        const rows = filteredUsers.map(u => [
            u.id,
            `"${(u.name || '').replace(/"/g, '""')}"`,
            `"${(u.email || '').replace(/"/g, '""')}"`,
            u.role,
            u.status || 'Active',
            u.walletBalance?.sll ?? 0,
            u.walletBalance?.usd ?? 0,
        ]);
        const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `quantummint-users-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        toast.success(`Exported ${filteredUsers.length} users to CSV`);
    };

    const handleAddUserSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!newUser.name.trim() || !newUser.email.trim()) {
            toast.error('Name and email are required.');
            return;
        }
        const created: User = {
            id: `user-${Date.now()}`,
            name: newUser.name.trim(),
            email: newUser.email.trim(),
            role: newUser.role,
            status: 'Active',
            walletBalance: { sll: 0, usd: 0 },
            avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(newUser.email.trim())}`,
        };
        const updated = [created, ...users];
        setUsers(updated);
        try {
            localStorage.setItem('qm_mock_users_list', JSON.stringify(updated));
        } catch {
            // ignore
        }
        setShowAddModal(false);
        setNewUser({ name: '', email: '', role: 'learner' });
        toast.success(`Added user ${created.name}`);
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-screen bg-slate-50">
                <Loader2 className="w-12 h-12 animate-spin text-quantum-600" />
            </div>
        );
    }

    return (
        <div className="p-8 max-w-7xl mx-auto space-y-6 animate-in fade-in">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-slate-900">User Management</h1>
                    <p className="text-slate-500">View, edit, and manage system users.</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={handleExportCsv} className="gap-2">
                        <Download size={16} /> Export CSV
                    </Button>
                    <Button onClick={() => setShowAddModal(true)} className="gap-2">
                        <UserPlus size={16} /> Add New User
                    </Button>
                </div>
            </div>

            {/* Filters */}
            <Card>
                <CardContent className="p-4 flex flex-col md:flex-row gap-4 items-center">
                    <div className="relative flex-1 w-full">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                        <input
                            type="text"
                            placeholder="Search by name or email..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                        />
                    </div>
                    <div className="flex items-center gap-2 w-full md:w-auto">
                        <Filter size={18} className="text-slate-400" />
                        <select
                            className="border border-slate-200 rounded-lg p-2 text-sm outline-none focus:border-emerald-500"
                            value={filterRole}
                            onChange={(e) => setFilterRole(e.target.value as 'ALL' | 'learner' | 'seller' | 'admin')}
                        >
                            <option value="ALL">All Roles</option>
                            <option value="learner">Learners</option>
                            <option value="seller">Sellers / Educators</option>
                            <option value="admin">Admins</option>
                        </select>
                    </div>
                </CardContent>
            </Card>

            {/* User List */}
            <div className="grid grid-cols-1 gap-4">
                {filteredUsers.length === 0 ? (
                    <div className="text-center py-12 text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                        No users found matching your criteria.
                    </div>
                ) : (
                    filteredUsers.map(user => (
                        <div key={user.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col md:flex-row items-center gap-4">
                            <img
                                src={user.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user.email || user.name)}`}
                                alt={user.name}
                                className="w-12 h-12 rounded-full object-cover border border-slate-100 bg-slate-50"
                            />

                            <div className="flex-1 text-center md:text-left">
                                <h3 className="font-bold text-slate-900">{user.name}</h3>
                                <div className="flex items-center justify-center md:justify-start gap-2 text-sm text-slate-500">
                                    <Mail size={12} />
                                    {user.email || 'No email'}
                                </div>
                                <div className="text-xs text-slate-400 mt-1">
                                    Wallet: Le {(user.walletBalance?.sll ?? 0).toLocaleString()} • ${(user.walletBalance?.usd ?? 0).toFixed(2)} USD
                                </div>
                            </div>

                            <div className="flex items-center gap-4">
                                <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${(user.role as string).toLowerCase() === 'admin' ? 'bg-purple-100 text-purple-700' :
                                    (user.role as string).toLowerCase() === 'seller' || (user.role as string).toLowerCase() === 'educator' ? 'bg-blue-100 text-blue-700' :
                                        'bg-emerald-100 text-emerald-700'
                                    }`}>
                                    {user.role}
                                </span>

                                <span className={`flex items-center gap-1 text-sm font-medium ${user.status === 'Suspended' ? 'text-red-500' :
                                    user.status === 'Pending' ? 'text-orange-500' :
                                        'text-emerald-600'
                                    }`}>
                                    {user.status === 'Suspended' ? <Ban size={14} /> :
                                        user.status === 'Pending' ? <Shield size={14} /> :
                                            <CheckCircle size={14} />}
                                    {user.status || 'Active'}
                                </span>
                            </div>

                            <div className="flex items-center gap-2 border-t md:border-t-0 md:border-l border-slate-100 pt-4 md:pt-0 md:pl-4 mt-4 md:mt-0 w-full md:w-auto justify-center">
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-emerald-600 hover:bg-emerald-50"
                                    onClick={() => {
                                        setAdjustTarget(user);
                                        setAdjustAmount('');
                                    }}
                                >
                                    Adjust Balance
                                </Button>
                                <select
                                    className="text-xs border border-slate-200 rounded p-1"
                                    value={user.role}
                                    onChange={(e) => handleRoleChange(user.id, e.target.value)}
                                >
                                    <option value="learner">Learner</option>
                                    <option value="seller">Seller</option>
                                    <option value="admin">Admin</option>
                                </select>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* Balance Adjustment Modal */}
            {adjustTarget && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <form onSubmit={handleBalanceAdjustSubmit} className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
                        <div className="flex justify-between items-center">
                            <h3 className="text-lg font-bold text-slate-900">Adjust Balance</h3>
                            <button type="button" onClick={() => setAdjustTarget(null)} className="text-slate-400 hover:text-slate-600">
                                <X size={18} />
                            </button>
                        </div>
                        <p className="text-sm text-slate-600">
                            Adjusting wallet for <strong>{adjustTarget.name}</strong> ({adjustTarget.email})
                        </p>
                        <div className="grid grid-cols-3 gap-3">
                            <div className="col-span-2">
                                <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Amount (use - for debit)</label>
                                <input
                                    type="number"
                                    step="any"
                                    required
                                    value={adjustAmount}
                                    onChange={(e) => setAdjustAmount(e.target.value)}
                                    placeholder="e.g. 50000 or -20"
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Currency</label>
                                <select
                                    value={adjustCurrency}
                                    onChange={(e) => setAdjustCurrency(e.target.value as 'SLL' | 'USD')}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                                >
                                    <option value="SLL">SLL</option>
                                    <option value="USD">USD</option>
                                </select>
                            </div>
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <Button type="button" variant="outline" onClick={() => setAdjustTarget(null)}>Cancel</Button>
                            <Button type="submit">Apply Adjustment</Button>
                        </div>
                    </form>
                </div>
            )}

            {/* Add New User Modal */}
            {showAddModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <form onSubmit={handleAddUserSubmit} className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
                        <div className="flex justify-between items-center">
                            <h3 className="text-lg font-bold text-slate-900">Add New User</h3>
                            <button type="button" onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">
                                <X size={18} />
                            </button>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Full Name</label>
                            <input
                                type="text"
                                required
                                value={newUser.name}
                                onChange={(e) => setNewUser(prev => ({ ...prev, name: e.target.value }))}
                                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                                placeholder="e.g. Foday Kamara"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Email Address</label>
                            <input
                                type="email"
                                required
                                value={newUser.email}
                                onChange={(e) => setNewUser(prev => ({ ...prev, email: e.target.value }))}
                                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                                placeholder="user@quantummint.com"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Role</label>
                            <select
                                value={newUser.role}
                                onChange={(e) => setNewUser(prev => ({ ...prev, role: e.target.value as 'learner' | 'seller' | 'admin' }))}
                                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                            >
                                <option value="learner">Learner</option>
                                <option value="seller">Seller / Educator</option>
                                <option value="admin">Admin</option>
                            </select>
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <Button type="button" variant="outline" onClick={() => setShowAddModal(false)}>Cancel</Button>
                            <Button type="submit">Create User</Button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
};




