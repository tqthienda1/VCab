import React, { createContext, useContext, useState } from 'react';
import { UserProfile } from '../types';

interface AuthContextType {
  user: UserProfile | null;
  loading: boolean;
  isConfigured: boolean;
  signOut: () => Promise<void>;
}

const defaultLocalUser: UserProfile = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'local@vcab.app',
  displayName: 'VCab Learner',
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(defaultLocalUser);
  const [loading] = useState<boolean>(false);

  const signOut = async () => {
    // Local mode: keep the default local account active
    setUser(defaultLocalUser);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isConfigured: true,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
