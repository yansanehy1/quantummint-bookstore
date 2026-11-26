import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import Button from '../components/ui/Button';
import { User, BookOpen } from 'lucide-react';
import { toast } from 'sonner';

const Login: React.FC = () => {
  const { login, isLoading, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  console.log('Login Page Rendered. isLoading:', isLoading, 'isAuthenticated:', isAuthenticated);

  // Redirect if already authenticated
  useEffect(() => {
    if (isAuthenticated) {
      console.log('User is authenticated, redirecting...');
      const from = (location.state as any)?.from?.pathname || '/';
      navigate(from, { replace: true });
    }
  }, [isAuthenticated, navigate, location]);

  useEffect(() => {
    document.title = 'Login - QuantumMint Bookstore';
  }, []);
  const [role, setRole] = useState<'learner' | 'seller'>('learner');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log('handleSubmit triggered');
    setError('');
    
    if (!email.trim()) {
      console.log('Validation failed: No email');
      setError('Please enter an email address');
      toast.error('Please enter an email address');
      return;
    }
    
    if (!password.trim()) {
      console.log('Validation failed: No password');
      setError('Please enter a password');
      toast.error('Please enter a password');
      return;
    }

    try {
      console.log('Calling login service for:', email);
      await login({ email, password });
      console.log('Login service call finished successfully');
      toast.success('Successfully signed in!');
    } catch (err) {
      console.error('Login service call failed:', err);
      const msg = err instanceof Error ? err.message : 'Login failed. Please try again.';
      setError(msg);
      toast.error(msg);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <img src="/logo.png" alt="QuantumMint Logo" className="w-20 h-20 object-contain" />
        </div>
        <h2 className="mt-6 text-center text-3xl font-extrabold text-slate-900">
          Sign in to QuantumMint
        </h2>
        <p className="mt-2 text-center text-sm text-slate-600">
          Don't have an account? <a href="/register" className="font-medium text-quantum-600 hover:text-quantum-500">Sign up now</a>
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10 border border-slate-100">
          <form className="space-y-6" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                Email address
              </label>
              <div className="mt-1">
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="appearance-none block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm placeholder-slate-400 focus:outline-none focus:ring-quantum-500 focus:border-quantum-500 sm:text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                Password
              </label>
              <div className="mt-1">
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="appearance-none block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm placeholder-slate-400 focus:outline-none focus:ring-quantum-500 focus:border-quantum-500 sm:text-sm"
                  placeholder="Enter your password"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-md bg-red-50 p-4 border border-red-200">
                <p className="text-sm font-medium text-red-800">{error}</p>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700">I am a...</label>
              <div className="mt-1 grid grid-cols-2 gap-3">
                <div
                  onClick={() => setRole('learner')}
                  className={`cursor-pointer p-3 border rounded-md text-center flex flex-col items-center gap-2 transition-all ${role === 'learner' ? 'border-quantum-500 bg-quantum-50 ring-1 ring-quantum-500' : 'border-slate-300 hover:bg-slate-50'}`}
                >
                  <BookOpen className={role === 'learner' ? 'text-quantum-600' : 'text-slate-400'} />
                  <span className={`text-sm font-medium ${role === 'learner' ? 'text-quantum-900' : 'text-slate-500'}`}>Learner</span>
                </div>
                <div
                  onClick={() => setRole('seller')}
                  className={`cursor-pointer p-3 border rounded-md text-center flex flex-col items-center gap-2 transition-all ${role === 'seller' ? 'border-quantum-500 bg-quantum-50 ring-1 ring-quantum-500' : 'border-slate-300 hover:bg-slate-50'}`}
                >
                  <User className={role === 'seller' ? 'text-quantum-600' : 'text-slate-400'} />
                  <span className={`text-sm font-medium ${role === 'seller' ? 'text-quantum-900' : 'text-slate-500'}`}>Seller</span>
                </div>
              </div>
            </div>

            <div>
              <Button
                type="submit"
                className="w-full flex justify-center py-2 px-4"
                isLoading={isLoading}
              >
                Sign in
              </Button>
            </div>
          </form>

          {/* Quick Demo Logins */}
          <div className="mt-6 pt-6 border-t border-slate-200">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 text-center">
              Quick Demo Accounts
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setEmail('learner@quantummint.com');
                  setPassword('demo123');
                  setRole('learner');
                }}
                className="text-xs py-1.5 px-2 bg-slate-100 hover:bg-quantum-50 hover:text-quantum-700 text-slate-700 font-medium rounded border border-slate-200 transition"
              >
                🎓 Learner
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail('creator@quantummint.com');
                  setPassword('demo123');
                  setRole('seller');
                }}
                className="text-xs py-1.5 px-2 bg-slate-100 hover:bg-quantum-50 hover:text-quantum-700 text-slate-700 font-medium rounded border border-slate-200 transition"
              >
                ✍️ Creator
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail('admin@quantummint.com');
                  setPassword('demo123');
                }}
                className="text-xs py-1.5 px-2 bg-slate-100 hover:bg-quantum-50 hover:text-quantum-700 text-slate-700 font-medium rounded border border-slate-200 transition"
              >
                🛡️ Admin
              </button>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

export default Login;

