import React, { useState } from 'react';
import { Cloud, Database, KeyRound, LogOut, Sparkles, X } from 'lucide-react';
import { User } from 'firebase/auth';
import {
  FirebaseConfigInput,
  getEnvFirebaseConfig,
  saveCustomFirebaseConfig,
  signInEmail,
  signInWithGoogle,
  signOutFirebase,
  signUpEmail,
} from '../services/firebaseService';
import { getGeminiApiKey, saveGeminiApiKey } from '../services/geminiService';

interface CloudSettingsModalProps {
  user: User | null;
  firebaseConfigured: boolean;
  onClose: () => void;
  onConfigSaved: () => void;
}

export const CloudSettingsModal: React.FC<CloudSettingsModalProps> = ({
  user,
  firebaseConfigured,
  onClose,
  onConfigSaved,
}) => {
  const existingCfg = getEnvFirebaseConfig();
  const [geminiKey, setGeminiKey] = useState(getGeminiApiKey());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [fbApiKey, setFbApiKey] = useState(existingCfg?.apiKey ?? '');
  const [fbAuthDomain, setFbAuthDomain] = useState(existingCfg?.authDomain ?? '');
  const [fbProjectId, setFbProjectId] = useState(existingCfg?.projectId ?? '');
  const [fbAppId, setFbAppId] = useState(existingCfg?.appId ?? '');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSaveKeys = (e: React.FormEvent) => {
    e.preventDefault();
    saveGeminiApiKey(geminiKey);
    if (fbApiKey.trim() && fbAuthDomain.trim() && fbProjectId.trim() && fbAppId.trim()) {
      const cfg: FirebaseConfigInput = {
        apiKey: fbApiKey.trim(),
        authDomain: fbAuthDomain.trim(),
        projectId: fbProjectId.trim(),
        appId: fbAppId.trim(),
      };
      saveCustomFirebaseConfig(cfg);
      setSavedMsg('Saved! Reloading Firebase connection...');
      onConfigSaved();
    } else {
      saveCustomFirebaseConfig(null);
      setSavedMsg('Gemini key updated (Firebase running in Local Mode).');
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailAuth = async (mode: 'signin' | 'signup') => {
    if (!email || !password) return;
    setAuthError(null);
    setAuthLoading(true);
    try {
      if (mode === 'signin') {
        await signInEmail(email, password);
      } else {
        await signUpEmail(email, password);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Cloud size={18} style={{ color: 'var(--primary)' }} />
            Firebase Cloud Sync & Gemini AI Settings
          </h3>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        {/* Auth Section */}
        <div
          style={{
            border: '1px solid var(--border)',
            borderRadius: '10px',
            padding: '14px',
            background: 'var(--surface-elevated)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Database size={15} /> Firestore Sync Status
            </strong>
            <span
              className={`badge ${
                user ? 'badge-success' : firebaseConfigured ? 'badge-indigo' : 'badge-neutral'
              }`}
            >
              {user
                ? `Synced: ${user.email || 'Authenticated User'}`
                : firebaseConfigured
                  ? 'Firebase Ready (Sign in to sync)'
                  : 'Local Persistence Mode'}
            </span>
          </div>

          {user ? (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => signOutFirebase()}
            >
              <LogOut size={14} /> Sign Out
            </button>
          ) : firebaseConfigured ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={authLoading}
                onClick={handleGoogleSignIn}
              >
                Sign in with Google
              </button>
              <div className="form-grid">
                <input
                  type="email"
                  className="input"
                  placeholder="Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <input
                  type="password"
                  className="input"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={authLoading}
                  onClick={() => handleEmailAuth('signin')}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={authLoading}
                  onClick={() => handleEmailAuth('signup')}
                >
                  Create Account
                </button>
              </div>
              {authError && (
                <div style={{ color: 'var(--danger)', fontSize: '0.82rem' }}>
                  {authError}
                </div>
              )}
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              Your schedule automatically persists to browser storage. To enable live
              multi-device Firebase Auth + Cloud Firestore sync, enter your Firebase Web
              Config below (or set <code>VITE_FIREBASE_*</code> in <code>.env</code>).
            </p>
          )}
        </div>

        {/* Config Keys Form */}
        <form onSubmit={handleSaveKeys} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="field">
            <label htmlFor="gemini-key" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Sparkles size={13} /> Google Gemini API Key (Optional, for AI Syllabus Parsing)
            </label>
            <input
              id="gemini-key"
              type="password"
              className="input"
              placeholder="AIza..."
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
            />
          </div>

          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <KeyRound size={13} /> Firebase Web App Config (Optional)
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="fb-key">API Key</label>
              <input
                id="fb-key"
                className="input"
                placeholder="VITE_FIREBASE_API_KEY"
                value={fbApiKey}
                onChange={(e) => setFbApiKey(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="fb-domain">Auth Domain</label>
              <input
                id="fb-domain"
                className="input"
                placeholder="your-app.firebaseapp.com"
                value={fbAuthDomain}
                onChange={(e) => setFbAuthDomain(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="fb-proj">Project ID</label>
              <input
                id="fb-proj"
                className="input"
                placeholder="your-project-id"
                value={fbProjectId}
                onChange={(e) => setFbProjectId(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="fb-app">App ID</label>
              <input
                id="fb-app"
                className="input"
                placeholder="1:123456:web:abc"
                value={fbAppId}
                onChange={(e) => setFbAppId(e.target.value)}
              />
            </div>
          </div>

          {savedMsg && (
            <div className="badge badge-success" style={{ padding: '8px 12px', borderRadius: '8px' }}>
              {savedMsg}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" className="btn" onClick={onClose}>
              Close
            </button>
            <button type="submit" className="btn btn-primary">
              Save Configuration
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
