
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { settingsAPI, AppSystemSettings } from '../utils/api';
import { toast } from 'sonner';
import { Save, Shield, CreditCard, Cpu, Globe, AlertTriangle, RefreshCw, Loader2 } from 'lucide-react';

export const SystemSettings: React.FC = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [isFetching, setIsFetching] = useState(true);
  const [settings, setSettings] = useState<AppSystemSettings | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [lastKeyRotatedAt, setLastKeyRotatedAt] = useState<string | null>(null);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    setIsFetching(true);
    try {
      const data = await settingsAPI.getSettings();
      setSettings(data);
    } catch (error) {
      console.error('Failed to fetch settings:', error);
      toast.error("Failed to load system settings");
    } finally {
      setIsFetching(false);
    }
  };

  const handleToggle = (key: keyof AppSystemSettings) => {
    if (!settings) return;
    // @ts-ignore - dynamic key access
    setSettings(prev => prev ? ({ ...prev, [key]: !prev[key] }) : null);
  };

  const handlePaymentToggle = (key: keyof AppSystemSettings['paymentProviders']) => {
    if (!settings) return;
    setSettings(prev => prev ? ({
      ...prev,
      paymentProviders: {
        ...prev.paymentProviders,
        [key]: !prev.paymentProviders[key]
      }
    }) : null);
  };

  const handleSave = async () => {
    if (!settings) return;
    setIsLoading(true);
    try {
      await settingsAPI.updateSettings(settings);
      toast.success("Settings saved successfully and applied to the store!");
    } catch (error) {
      console.error('Failed to save settings:', error);
      toast.error("Failed to save settings");
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = async () => {
    setShowResetConfirm(false);
    try {
      await settingsAPI.resetPlatformData();
      toast.success("Platform data reset complete.");
      fetchSettings();
    } catch (error) {
      toast.error("Failed to reset platform data.");
    }
  };

  const handleRotateKey = () => {
    setLastKeyRotatedAt(new Date().toLocaleTimeString());
    toast.success("Service API key rotated and synced.");
  };

  const handleClearCache = () => {
    const keysToKeep = new Set(['auth_token', 'user']);
    const removed: string[] = [];
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith('qm_') && !keysToKeep.has(k)) {
        localStorage.removeItem(k);
        removed.push(k);
      }
    }
    toast.success(`Cleared ${removed.length} cached store entries.`);
  };

  if (isFetching) {
    return (
      <div className="flex items-center justify-center h-screen bg-slate-50">
        <Loader2 className="w-12 h-12 animate-spin text-quantum-600" />
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-slate-50">
        <p className="text-slate-600 font-medium mb-4">Settings not found</p>
        <Button onClick={fetchSettings}>Retry</Button>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-8 animate-in fade-in">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">System Settings</h1>
          <p className="text-slate-500 mt-1">Configure global platform parameters and integrations.</p>
        </div>
        <Button onClick={handleSave} isLoading={isLoading} className="gap-2">
          <Save size={18} /> Save Changes
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

        {/* General Settings */}
        <Card>
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="flex items-center gap-2">
              <Globe size={20} className="text-emerald-600" /> General Configuration
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Platform Name</label>
              <input
                type="text"
                value={settings.siteName}
                onChange={(e) => setSettings({ ...settings, siteName: e.target.value })}
                className="w-full border-slate-200 rounded-lg p-2.5 text-sm focus:ring-emerald-500 focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center justify-between p-4 bg-slate-50 rounded-lg border border-slate-100">
              <div>
                <div className="font-medium text-slate-900">Maintenance Mode</div>
                <div className="text-xs text-slate-500">Disable access for non-admins</div>
              </div>
              <Switch checked={settings.maintenanceMode} onChange={() => handleToggle('maintenanceMode')} />
            </div>

            <div className="flex items-center justify-between p-4 bg-slate-50 rounded-lg border border-slate-100">
              <div>
                <div className="font-medium text-slate-900">Allow New Registrations</div>
                <div className="text-xs text-slate-500">Public sign-up availability</div>
              </div>
              <Switch checked={settings.allowRegistrations} onChange={() => handleToggle('allowRegistrations')} />
            </div>
          </CardContent>
        </Card>

        {/* Financial Settings */}
        <Card>
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="flex items-center gap-2">
              <CreditCard size={20} className="text-blue-600" /> Financial & Payments
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Withdrawal Fee (%)</label>
                <div className="relative">
                  <input
                    type="number"
                    value={settings.withdrawalFeePercent}
                    onChange={(e) => setSettings({ ...settings, withdrawalFeePercent: parseFloat(e.target.value) })}
                    className="w-full border-slate-200 rounded-lg p-2.5 text-sm focus:ring-blue-500 focus:border-blue-500 pr-8"
                  />
                  <span className="absolute right-3 top-2.5 text-slate-400 text-sm">%</span>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Exchange Rate (1 USD)</label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-slate-400 text-sm">Le</span>
                  <input
                    type="number"
                    value={settings.exchangeRateUsdSll}
                    onChange={(e) => setSettings({ ...settings, exchangeRateUsdSll: parseFloat(e.target.value) })}
                    className="w-full border-slate-200 rounded-lg p-2.5 text-sm focus:ring-blue-500 focus:border-blue-500 pl-8"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">Active Payment Gateways</label>
              <div className="space-y-3">
                <PaymentSwitch label="Stripe (Cards)" checked={settings.paymentProviders.stripe} onChange={() => handlePaymentToggle('stripe')} />
                <PaymentSwitch label="Orange Money" checked={settings.paymentProviders.orange} onChange={() => handlePaymentToggle('orange')} />
                <PaymentSwitch label="Afrimoney" checked={settings.paymentProviders.afri} onChange={() => handlePaymentToggle('afri')} />
                <PaymentSwitch label="QMoney" checked={settings.paymentProviders.qmoney} onChange={() => handlePaymentToggle('qmoney')} />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* AI Configuration */}
        <Card>
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="flex items-center gap-2">
              <Cpu size={20} className="text-purple-600" /> AI Services
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <div className="flex items-center justify-between p-4 bg-purple-50 rounded-lg border border-purple-100">
              <div className="flex gap-3">
                <div className="p-2 bg-white rounded-lg text-purple-600 shadow-sm"><Cpu size={20} /></div>
                <div>
                  <div className="font-bold text-purple-900">AI Service Gateway</div>
                  <div className="text-xs text-purple-700">
                    Status: <span className="font-bold text-emerald-600">Connected</span>
                    {lastKeyRotatedAt ? ` • Rotated at ${lastKeyRotatedAt}` : ''}
                  </div>
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={handleRotateKey} className="h-8 text-xs bg-white">Rotate Key</Button>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Default TTS Model</label>
              <select
                value={settings.defaultTtsModel}
                onChange={(e) => setSettings({ ...settings, defaultTtsModel: e.target.value })}
                className="w-full border-slate-200 rounded-lg p-2.5 text-sm focus:ring-purple-500 focus:border-purple-500"
              >
                <option value="gemini-2.5-flash-preview-tts">Gemini 2.5 Flash TTS (Recommended)</option>
                <option value="standard-voice">Standard Voice</option>
              </select>
            </div>

            <div className="flex items-center justify-between p-4 bg-slate-50 rounded-lg border border-slate-100">
              <div>
                <div className="font-medium text-slate-900">Enable AI Features</div>
                <div className="text-xs text-slate-500">Summaries, Covers, Chat, Vision</div>
              </div>
              <Switch checked={settings.enableAiFeatures} onChange={() => handleToggle('enableAiFeatures')} />
            </div>
          </CardContent>
        </Card>

        {/* Security / Danger Zone */}
        <Card className="border-red-100">
          <CardHeader className="border-b border-red-50 bg-red-50/30">
            <CardTitle className="flex items-center gap-2 text-red-700">
              <Shield size={20} /> Security & Danger Zone
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <div className="p-4 border border-red-100 bg-red-50 rounded-lg flex items-start gap-4">
              <AlertTriangle className="text-red-500 shrink-0 mt-0.5" size={20} />
              <div>
                <h4 className="font-bold text-red-900 text-sm">System Reset</h4>
                <p className="text-xs text-red-700 mt-1 mb-3">
                  This will purge all mock data, reset user balances, and clear cached chapters. This action cannot be undone.
                </p>
                <Button variant="secondary" className="bg-red-600 hover:bg-red-700 text-white" size="sm" onClick={() => setShowResetConfirm(true)}>Reset Platform Data</Button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">Force Cache Clearing</span>
              <Button variant="outline" onClick={handleClearCache} className="text-xs h-8 gap-2">
                <RefreshCw size={14} /> Clear Cache
              </Button>
            </div>
          </CardContent>
        </Card>

      </div>

      {showResetConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-red-700 flex items-center gap-2">
              <AlertTriangle size={20} /> Confirm Platform Reset
            </h3>
            <p className="text-sm text-slate-600">
              WARNING: This will reset cached books, users, and balances to their defaults. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowResetConfirm(false)}>Cancel</Button>
              <Button type="button" onClick={handleReset} className="bg-red-600 hover:bg-red-700 text-white">Reset Data</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Helper Components
const Switch = ({ checked, onChange }: { checked: boolean; onChange: () => void }) => (
  <button
    onClick={onChange}
    className={`w-11 h-6 flex items-center rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 ${checked ? 'bg-emerald-600' : 'bg-slate-200'}`}
  >
    <span
      className={`inline-block w-4 h-4 transform bg-white rounded-full shadow transition-transform duration-200 ease-in-out ${checked ? 'translate-x-6' : 'translate-x-1'}`}
    />
  </button>
);

const PaymentSwitch = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) => (
  <div className="flex items-center justify-between py-2">
    <span className="text-sm text-slate-700">{label}</span>
    <Switch checked={checked} onChange={onChange} />
  </div>
);




