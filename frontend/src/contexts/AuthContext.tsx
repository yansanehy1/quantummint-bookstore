import { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { authService } from '../api/services/authService';
import type { User } from '../types/types';
import type { LoginRequest, RegisterRequest } from '../api/services/authService';

interface AuthContextType {
    isAuthenticated: boolean;
    user: User | null;
    isLoading: boolean;
    login: (credentials: LoginRequest) => Promise<void>;
    register: (data: RegisterRequest) => Promise<void>;
    logout: () => Promise<void>;
    updateUser: (updates: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const currentUser = authService.getCurrentUser();
        if (currentUser) {
            setUser(currentUser);
        }
        setIsLoading(false);
    }, []);

    const login = async (credentials: LoginRequest) => {
        console.log('AuthContext: login function called', credentials.email);
        setIsLoading(true);
        try {
            console.log('AuthContext: Calling authService.login');
            const { user: userData } = await authService.login(credentials);
            console.log('AuthContext: authService.login success', userData);
            setUser(userData);
        } catch (error) {
            console.error('AuthContext: login failed', error);
            setIsLoading(false);
            throw error;
        } finally {
            console.log('AuthContext: login finally block');
            setIsLoading(false);
        }
    };

    const register = async (data: RegisterRequest) => {
        console.log('AuthContext: register function called', data.email);
        setIsLoading(true);
        try {
            console.log('AuthContext: Calling authService.register');
            const { user: userData } = await authService.register(data);
            console.log('AuthContext: authService.register success', userData);
            setUser(userData);
        } catch (error) {
            console.error('AuthContext: register failed', error);
            setIsLoading(false);
            throw error;
        } finally {
            console.log('AuthContext: register finally block');
            setIsLoading(false);
        }
    };

    const logout = async () => {
        await authService.logout();
        setUser(null);
    };

    const updateUser = (updates: Partial<User>) => {
        setUser(prev => {
            const next = prev ? { ...prev, ...updates } : (updates as User);
            localStorage.setItem('user', JSON.stringify(next));
            return next;
        });
    };

    return (
        <AuthContext.Provider
            value={{
                isAuthenticated: !!user,
                user,
                isLoading,
                login,
                register,
                logout,
                updateUser
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
