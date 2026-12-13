import React from 'react';
import { Sun, Moon, User } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { useTheme } from './context/ThemeContext';

export const App: React.FC = () => {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 flex flex-col items-center justify-center p-6">
      <div className="glass-panel rounded-3xl p-8 max-w-md w-full text-center space-y-4">
        <img src="/logo.png" alt="VCab Logo" className="w-12 h-12 mx-auto object-contain" />
        <h1 className="text-xl font-bold">VCab Studio</h1>
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          Smart English Vocabulary Learning Workspace
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-xl bg-white/60 dark:bg-zinc-800/60 border border-slate-200/60 dark:border-white/10 cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-sky-400" /> : <Moon className="w-4 h-4 text-sky-600" />}
          </button>
          <div className="inline-flex items-center gap-2 text-xs font-medium">
            <User className="w-4 h-4 text-sky-500" />
            <span>{user?.displayName || 'Local User'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;
