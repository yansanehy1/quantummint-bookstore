import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, Trash2, Settings, BookOpen, ShoppingCart, Gift, CreditCard, Star } from 'lucide-react';
import { toast } from 'sonner';

const NOTIF_STORAGE_KEY = 'qm_notifications_v1';
const PREFS_STORAGE_KEY = 'qm_notif_prefs_v1';

type NotifType = 'purchase' | 'new_release' | 'gift' | 'payment' | 'review';

interface StoredNotification {
    id: string;
    type: NotifType;
    title: string;
    message: string;
    time: string;
    read: boolean;
}

const ICON_MAP: Record<NotifType, { icon: React.ComponentType<{ className?: string; size?: number }>; bg: string; fg: string }> = {
    purchase: { icon: ShoppingCart, bg: 'bg-emerald-100', fg: 'text-emerald-600' },
    new_release: { icon: BookOpen, bg: 'bg-blue-100', fg: 'text-blue-600' },
    gift: { icon: Gift, bg: 'bg-purple-100', fg: 'text-purple-600' },
    payment: { icon: CreditCard, bg: 'bg-green-100', fg: 'text-green-600' },
    review: { icon: Star, bg: 'bg-amber-100', fg: 'text-amber-600' },
};

const DEFAULT_NOTIFICATIONS: StoredNotification[] = [
    {
        id: '1',
        type: 'purchase',
        title: 'Purchase Successful',
        message: 'You successfully purchased "Quantum Mechanics & Relativity in Practice"',
        time: '5 minutes ago',
        read: false,
    },
    {
        id: '2',
        type: 'new_release',
        title: 'New Book Available',
        message: 'A new book by Dr. Sarah Chen is now available in your favorite category',
        time: '2 hours ago',
        read: false,
    },
    {
        id: '3',
        type: 'gift',
        title: 'Gift Received',
        message: 'John Doe sent you a gift: "Mathematics for SSS Students"',
        time: '1 day ago',
        read: true,
    },
    {
        id: '4',
        type: 'payment',
        title: 'Wallet Topped Up',
        message: 'Your wallet has been credited with $50.00',
        time: '2 days ago',
        read: true,
    },
    {
        id: '5',
        type: 'review',
        title: 'New Review on Your Book',
        message: 'Someone left a 5-star review on "Organic Chemistry & Molecular Kinetics"',
        time: '3 days ago',
        read: true,
    }
];

const DEFAULT_PREFS = [
    { id: 'releases', label: 'New book releases', enabled: true },
    { id: 'purchases', label: 'Purchase confirmations', enabled: true },
    { id: 'gifts', label: 'Gifts and rewards', enabled: true },
    { id: 'reviews', label: 'Reviews and ratings', enabled: false },
    { id: 'marketing', label: 'Marketing emails', enabled: false }
];

export const Notifications: React.FC = () => {
    const navigate = useNavigate();
    const [filter, setFilter] = useState<'all' | 'unread' | 'read'>('all');
    const [notifications, setNotifications] = useState<StoredNotification[]>(() => {
        try {
            const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
            return raw ? (JSON.parse(raw) as StoredNotification[]) : DEFAULT_NOTIFICATIONS;
        } catch {
            return DEFAULT_NOTIFICATIONS;
        }
    });

    const [prefs, setPrefs] = useState(() => {
        try {
            const raw = localStorage.getItem(PREFS_STORAGE_KEY);
            return raw ? (JSON.parse(raw) as typeof DEFAULT_PREFS) : DEFAULT_PREFS;
        } catch {
            return DEFAULT_PREFS;
        }
    });

    useEffect(() => {
        try {
            localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(notifications));
        } catch {
            // ignore
        }
    }, [notifications]);

    useEffect(() => {
        try {
            localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
        } catch {
            // ignore
        }
    }, [prefs]);

    const markAsRead = (id: string) => {
        setNotifications(notifs =>
            notifs.map(n => n.id === id ? { ...n, read: true } : n)
        );
    };

    const markAllAsRead = () => {
        setNotifications(notifs =>
            notifs.map(n => ({ ...n, read: true }))
        );
        toast.success('All notifications marked as read');
    };

    const deleteNotification = (id: string) => {
        setNotifications(notifs => notifs.filter(n => n.id !== id));
    };

    const togglePref = (id: string) => {
        setPrefs(prev => prev.map(p => p.id === id ? { ...p, enabled: !p.enabled } : p));
        toast.success('Notification preference saved');
    };

    const filteredNotifications = notifications.filter(n => {
        if (filter === 'unread') return !n.read;
        if (filter === 'read') return n.read;
        return true;
    });

    const unreadCount = notifications.filter(n => !n.read).length;

    return (
        <div className="min-h-screen bg-slate-50 p-6">
            <div className="max-w-4xl mx-auto">
                {/* Header */}
                <div className="mb-8">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-3">
                            <Bell className="text-emerald-600" size={32} />
                            <div>
                                <h1 className="text-3xl font-bold text-slate-900">Notifications</h1>
                                <p className="text-slate-600">
                                    {unreadCount > 0 ? `${unreadCount} unread notification${unreadCount !== 1 ? 's' : ''}` : 'All caught up!'}
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => navigate('/settings')}
                            className="flex items-center gap-2 px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                            <Settings size={20} />
                            <span>Settings</span>
                        </button>
                    </div>

                    {/* Filters */}
                    <div className="flex gap-2 bg-white rounded-lg p-2 shadow-sm">
                        {[
                            { key: 'all', label: 'All' },
                            { key: 'unread', label: 'Unread' },
                            { key: 'read', label: 'Read' }
                        ].map(({ key, label }) => (
                            <button
                                key={key}
                                onClick={() => setFilter(key as typeof filter)}
                                className={`flex-1 px-4 py-2 rounded-lg font-medium transition-colors ${filter === key
                                        ? 'bg-emerald-600 text-white'
                                        : 'text-slate-600 hover:bg-slate-100'
                                    }`}
                            >
                                {label}
                                {key === 'unread' && unreadCount > 0 && (
                                    <span className="ml-2 px-2 py-0.5 bg-white bg-opacity-20 rounded-full text-xs">
                                        {unreadCount}
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Actions */}
                {filteredNotifications.length > 0 && unreadCount > 0 && (
                    <div className="mb-4">
                        <button
                            onClick={markAllAsRead}
                            className="flex items-center gap-2 px-4 py-2 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors font-medium"
                        >
                            <Check size={18} />
                            <span>Mark all as read</span>
                        </button>
                    </div>
                )}

                {/* Notifications List */}
                {filteredNotifications.length === 0 ? (
                    <div className="bg-white rounded-xl shadow-sm p-12 text-center">
                        <Bell className="mx-auto text-slate-300 mb-4" size={64} />
                        <h2 className="text-2xl font-semibold text-slate-900 mb-2">No notifications</h2>
                        <p className="text-slate-600">
                            {filter === 'unread' ? "You're all caught up!" : 'No notifications to show'}
                        </p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {filteredNotifications.map(notification => {
                            const style = ICON_MAP[notification.type] || ICON_MAP.purchase;
                            const Icon = style.icon;
                            return (
                                <div
                                    key={notification.id}
                                    className={`bg-white rounded-xl shadow-sm overflow-hidden transition-all hover:shadow-md ${!notification.read ? 'border-l-4 border-emerald-600' : ''
                                        }`}
                                >
                                    <div className="p-4">
                                        <div className="flex gap-4">
                                            <div className={`flex-shrink-0 w-12 h-12 rounded-full ${style.bg} flex items-center justify-center`}>
                                                <Icon className={style.fg} size={24} />
                                            </div>

                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-start justify-between mb-1">
                                                    <h3 className="font-semibold text-slate-900">{notification.title}</h3>
                                                    {!notification.read && (
                                                        <div className="flex-shrink-0 w-2 h-2 rounded-full bg-emerald-600 ml-2 mt-2"></div>
                                                    )}
                                                </div>
                                                <p className="text-slate-600 mb-2">{notification.message}</p>
                                                <p className="text-xs text-slate-500">{notification.time}</p>
                                            </div>

                                            <div className="flex-shrink-0 flex gap-2">
                                                {!notification.read && (
                                                    <button
                                                        onClick={() => markAsRead(notification.id)}
                                                        className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                                                        title="Mark as read"
                                                    >
                                                        <Check size={18} />
                                                    </button>
                                                )}
                                                <button
                                                    onClick={() => deleteNotification(notification.id)}
                                                    className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                                    title="Delete notification"
                                                >
                                                    <Trash2 size={18} />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* Notification Preferences */}
                <div className="mt-8 bg-white rounded-xl shadow-sm p-6">
                    <h2 className="text-lg font-semibold text-slate-900 mb-4">Notification Preferences</h2>
                    <div className="space-y-4">
                        {prefs.map((pref) => (
                            <div key={pref.id} className="flex items-center justify-between">
                                <span className="text-slate-700">{pref.label}</span>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={pref.enabled}
                                        onChange={() => togglePref(pref.id)}
                                        className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-emerald-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                                </label>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};
