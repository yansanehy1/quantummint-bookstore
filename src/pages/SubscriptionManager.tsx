import * as React from 'react';
const { useState, useEffect } = React;
import { Subscription } from '../types';
import { SubscriptionCard } from '../components/SubscriptionCard';
import { PRICING } from '../types';
import { subscriptionsAPI } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';

export function SubscriptionManager() {
    const { user } = useAuth();
    const [subscription, setSubscription] = useState<Subscription | null>(null);
    const [loading, setLoading] = useState(true);
    const [showConfirmation, setShowConfirmation] = useState(false);
    const [pendingAction, setPendingAction] = useState<{
        type: 'subscribe' | 'upgrade' | 'cancel';
        tier?: Subscription['tier'];
    } | null>(null);

    useEffect(() => {
        fetchSubscription();
    }, []);

    const fetchSubscription = async () => {
        setLoading(true);
        try {
            const data = await subscriptionsAPI.getCurrent();
            setSubscription(data);
        } catch (error) {
            console.error('Failed to fetch subscription:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleSubscribe = (tier: Subscription['tier']) => {
        setPendingAction({ type: 'subscribe', tier });
        setShowConfirmation(true);
    };

    const handleUpgrade = (tier: Subscription['tier']) => {
        setPendingAction({ type: 'upgrade', tier });
        setShowConfirmation(true);
    };

    const handleCancel = () => {
        setPendingAction({ type: 'cancel' });
        setShowConfirmation(true);
    };

    const tierToPlanId: Record<NonNullable<Subscription['tier']>, '12hours' | '24hours' | '7days' | '30days'> = {
        halfDay: '12hours',
        daily: '24hours',
        weekly: '7days',
        monthly: '30days',
    };

    const confirmAction = async () => {
        if (!pendingAction) return;

        try {
            if (pendingAction.type === 'subscribe' || pendingAction.type === 'upgrade') {
                const tier = pendingAction.tier || 'monthly';
                const planId = tierToPlanId[tier];
                if (pendingAction.type === 'upgrade') {
                    await subscriptionsAPI.upgrade(planId);
                } else {
                    await subscriptionsAPI.subscribe(planId);
                }
                toast.success(`Successfully ${pendingAction.type === 'upgrade' ? 'upgraded' : 'subscribed'} to ${getTierName(tier)} plan!`);
            } else if (pendingAction.type === 'cancel') {
                await subscriptionsAPI.cancel();
                toast.success('Auto-renewal disabled successfully.');
            }
            await fetchSubscription();
        } catch (error) {
            console.error('Subscription action failed:', error);
            toast.error('Failed to process subscription. Please check your balance.');
        } finally {
            setShowConfirmation(false);
            setPendingAction(null);
        }
    };

    const cancelAction = () => {
        setShowConfirmation(false);
        setPendingAction(null);
    };

    const getTierName = (tier: Subscription['tier'] = 'monthly') => {
        const names: Record<NonNullable<Subscription['tier']>, string> = {
            halfDay: '12 Hours',
            daily: '24 Hours',
            weekly: '7 Days',
            monthly: '30 Days',
        };
        return names[tier] || '30 Days';
    };

    const getTierPrice = (tier: Subscription['tier']) => {
        return PRICING.subscription[tier];
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-20">
                <Loader2 className="w-12 h-12 animate-spin text-purple-600" />
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
            {/* Main Subscription Card */}
            <SubscriptionCard
                subscription={subscription}
                onSubscribe={handleSubscribe}
                onCancel={handleCancel}
                onUpgrade={handleUpgrade}
            />

            {/* Benefits Section */}
            <div className="bg-gradient-to-r from-purple-50 to-pink-50 dark:from-purple-900/20 dark:to-pink-900/20 rounded-lg p-6 border border-purple-200 dark:border-purple-800">
                <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
                    ✨ Subscription Benefits
                </h3>
                <div className="grid md:grid-cols-2 gap-4">
                    <div className="flex items-start gap-3">
                        <div className="text-2xl">♾️</div>
                        <div>
                            <h4 className="font-semibold text-gray-900 dark:text-white">Unlimited Listening</h4>
                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                Listen to any audiobook, any time, no limits
                            </p>
                        </div>
                    </div>
                    <div className="flex items-start gap-3">
                        <div className="text-2xl">💰</div>
                        <div>
                            <h4 className="font-semibold text-gray-900 dark:text-white">No Per-Minute Charges</h4>
                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                Fixed price, listen as much as you want
                            </p>
                        </div>
                    </div>
                    <div className="flex items-start gap-3">
                        <div className="text-2xl">📥</div>
                        <div>
                            <h4 className="font-semibold text-gray-900 dark:text-white">Offline Downloads</h4>
                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                Download and listen offline (coming soon)
                            </p>
                        </div>
                    </div>
                    <div className="flex items-start gap-3">
                        <div className="text-2xl">🎯</div>
                        <div>
                            <h4 className="font-semibold text-gray-900 dark:text-white">Support Creators</h4>
                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                75% of subscription revenue goes to creators
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Payment History */}
            {subscription && (
                <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
                    <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
                        💳 Payment History
                    </h3>
                    <div className="space-y-3">
                        <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                            <div>
                                <p className="font-medium text-gray-900 dark:text-white">
                                    {getTierName(subscription.tier)} Subscription
                                </p>
                                <p className="text-sm text-gray-600 dark:text-gray-400">
                                    {new Date(subscription.startDate).toLocaleDateString()}
                                </p>
                            </div>
                            <div className="text-right">
                                <p className="font-semibold text-gray-900 dark:text-white">
                                    Le {getTierPrice(subscription.tier).sll} (${getTierPrice(subscription.tier).usd.toFixed(3)})
                                </p>
                                <p className="text-sm text-green-600 dark:text-green-400">Paid</p>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Confirmation Modal */}
            {showConfirmation && pendingAction && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-2xl max-w-md w-full p-6">
                        <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
                            {pendingAction.type === 'cancel' && 'Cancel Subscription?'}
                            {pendingAction.type === 'subscribe' && 'Start Subscription?'}
                            {pendingAction.type === 'upgrade' && 'Upgrade Subscription?'}
                        </h3>

                        {pendingAction.type === 'cancel' && (
                            <div className="mb-6">
                                <p className="text-gray-700 dark:text-gray-300 mb-3">
                                    Your subscription will remain active until{' '}
                                    <strong>{new Date(subscription!.endDate).toLocaleDateString()}</strong>.
                                </p>
                                <p className="text-gray-600 dark:text-gray-400 text-sm">
                                    You can re-subscribe anytime. After expiration, you'll revert to pay-per-use
                                    (Le 1/hour or $0.017/hour).
                                </p>
                            </div>
                        )}

                        {(pendingAction.type === 'subscribe' || pendingAction.type === 'upgrade') && (
                            <div className="mb-6">
                                <div className="bg-purple-50 dark:bg-purple-900/20 rounded-lg p-4 mb-4">
                                    <div className="flex justify-between items-center mb-2">
                                        <span className="text-gray-700 dark:text-gray-300">
                                            {getTierName(pendingAction.tier!)} Plan
                                        </span>
                                        <span className="text-2xl font-bold text-purple-600 dark:text-purple-400">
                                            Le {getTierPrice(pendingAction.tier!).sll} (${getTierPrice(pendingAction.tier!).usd.toFixed(3)})
                                        </span>
                                    </div>
                                    <p className="text-sm text-gray-600 dark:text-gray-400">
                                        Unlimited listening for {pendingAction.tier === 'halfDay' ? '12 hours' : pendingAction.tier === 'daily' ? '24 hours' : pendingAction.tier === 'weekly' ? '7 days' : '30 days'}
                                    </p>
                                </div>
                                <p className="text-sm text-gray-600 dark:text-gray-400">
                                    You'll be charged immediately and your subscription will auto-renew.
                                </p>
                            </div>
                        )}

                        <div className="flex gap-3">
                            <button
                                onClick={cancelAction}
                                className="flex-1 px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-white rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors font-medium"
                            >
                                Go Back
                            </button>
                            <button
                                onClick={confirmAction}
                                className={`flex-1 px-4 py-2 rounded-lg font-medium transition-colors ${pendingAction.type === 'cancel'
                                    ? 'bg-red-600 hover:bg-red-700 text-white'
                                    : 'bg-purple-600 hover:bg-purple-700 text-white'
                                    }`}
                            >
                                {pendingAction.type === 'cancel' && 'Cancel Subscription'}
                                {pendingAction.type === 'subscribe' && 'Subscribe Now'}
                                {pendingAction.type === 'upgrade' && 'Upgrade Now'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
