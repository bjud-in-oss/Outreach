import React, { useState, useEffect, useCallback } from 'react';
import ReactDom from 'react-dom/client';
import './index.css';
import {
  OpenInviteBoard, InviteDetailView, ExpiredInviteLockView, HostWorkspaceView,
  InviteCard, PlatformPushSupportResult, evaluatePlatformPushSupport,
  readBrowserPushEnvironment, RelayServiceSubset,
} from './features/motesbryggan_invite';
import {
  parseMotesbrygganHash, loadAreaFilterPreference, saveAreaFilterPreference,
  loadStoredHostSession, saveStoredHostSession, createMotesbrygganRuntime,
  triggerIcsDownload, registerMotesbrygganSw, canonizeSwedishPhone,
} from './motesbryggan-shell';

function MotesbrygganMain() {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [route, setRoute] = useState(() => parseMotesbrygganHash());
  const [preference, setPreference] = useState(() => loadAreaFilterPreference());
  const [sessionState, setSessionState] = useState(() => loadStoredHostSession(Date.now()));
  const [invites, setInvites] = useState<InviteCard[]>([]);
  const [lastDemoOtp, setLastDemoOtp] = useState<string | null>(null);
  const [pushSupport] = useState<PlatformPushSupportResult>(() => evaluatePlatformPushSupport(readBrowserPushEnvironment()));
  const [isPushSubscribed, setIsPushSubscribed] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const [runtime] = useState(() => createMotesbrygganRuntime(Date.now(), (code) => setLastDemoOtp(code)));
  const { relayService, otpAuth } = runtime;

  const handleInvitesLoad = useCallback(async (currentNow: number) => {
    try {
      setNowMs(currentNow);
      setInvites(await relayService.listActiveInvites(currentNow));
    } catch (err) {
      console.warn('Failed to load invites:', err);
    }
  }, [relayService]);

  useEffect(() => {
    registerMotesbrygganSw();
    const onHashChange = () => setRoute(parseMotesbrygganHash());
    window.addEventListener('hashchange', onHashChange);
    handleInvitesLoad(Date.now());
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [handleInvitesLoad]);

  useEffect(() => saveAreaFilterPreference(preference), [preference]);
  useEffect(() => saveStoredHostSession(sessionState.session, nowMs, sessionState.sharedDevice), [sessionState, nowMs]);

  const handleRequestOtp = (phone: string) => {
    setGlobalError(null);
    try { const n = Date.now(); setNowMs(n); otpAuth.requestOtp(canonizeSwedishPhone(phone), '123456', n); }
    catch (e) { setGlobalError(e instanceof Error ? e.message : String(e)); }
  };
  const handleVerifyOtp = (phone: string, code: string) => {
    setGlobalError(null);
    try {
      const n = Date.now(); setNowMs(n);
      const sess = otpAuth.verifyOtp(canonizeSwedishPhone(phone), code, 'sess_' + n, n);
      setSessionState({ session: sess, sharedDevice: sessionState.sharedDevice });
      handleInvitesLoad(n);
    } catch (e) { setGlobalError(e instanceof Error ? e.message : String(e)); }
  };

  const activeInvite = route.view === 'invite' && route.inviteId ? invites.find((i) => i.id === route.inviteId) || null : null;
  const relaySubset: RelayServiceSubset = relayService;

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900 pb-12 font-sans" data-high-contrast={preference.highContrast ? 'true' : 'false'}>
      {!sessionState.session && (
        <div className="bg-amber-100 p-2 text-center text-sm border-b border-amber-300">
          Demoläge aktivt. Demo-nummer: <strong>+46701234567</strong>. {lastDemoOtp && <span>Senaste test-OTP: <strong>{lastDemoOtp}</strong></span>}
        </div>
      )}
      <nav className="p-4 bg-white shadow-sm flex gap-4 text-sm font-semibold border-b">
        <a href="#board" className={route.view === 'board' ? 'text-amber-700 underline' : 'text-stone-600'}>Anslagstavlan</a>
        <a href="#host" className={route.view === 'host' ? 'text-amber-700 underline' : 'text-stone-600'}>Värdvy (Workspace)</a>
      </nav>
      <main className="max-w-4xl mx-auto p-4 md:p-6">
        {globalError && <div className="p-4 mb-4 bg-red-100 text-red-800 rounded-lg text-sm">{globalError}</div>}
        {route.view === 'board' && (
          <OpenInviteBoard invites={invites} baseNowMs={nowMs} preference={preference} onChangePreference={setPreference} pushSupport={pushSupport} isPushSubscribed={isPushSubscribed} onSubscribePush={() => setIsPushSubscribed(true)} onUnsubscribePush={() => setIsPushSubscribed(false)} onSelectInvite={(inv) => { window.location.hash = `#invite/${inv.id}`; }} />
        )}
        {route.view === 'invite' && (
          <div>
            <button type="button" onClick={() => { window.location.hash = '#board'; }} className="mb-4 px-4 py-2 bg-stone-200 hover:bg-stone-300 rounded-lg text-sm font-medium">← Tillbaka till anslagstavlan</button>
            {!activeInvite ? (
              <ExpiredInviteLockView reason="utgangen_tid" language={preference.language} highContrast={preference.highContrast} onBackToBoard={() => { window.location.hash = '#board'; }} />
            ) : (
              <InviteDetailView invite={activeInvite} baseNowMs={nowMs} language={preference.language} highContrast={preference.highContrast} pushSupport={pushSupport} isPushWatchActive={preference.watchedInviteIds.includes(activeInvite.id)} onTogglePushWatch={(active) => { const next = active ? [...preference.watchedInviteIds, activeInvite.id] : preference.watchedInviteIds.filter((id) => id !== activeInvite.id); setPreference({ ...preference, watchedInviteIds: next }); }} onBackToBoard={() => { window.location.hash = '#board'; }} onDownloadIcs={triggerIcsDownload} />
            )}
          </div>
        )}
        {route.view === 'host' && (
          <HostWorkspaceView session={sessionState.session} invites={invites} baseNowMs={nowMs} sharedDevice={sessionState.sharedDevice} buildShareUrl={(inv) => `${window.location.origin}/motesbryggan.html#invite/${inv.id}`} relayService={relaySubset} onInvitesChanged={() => handleInvitesLoad(Date.now())} language={preference.language} highContrast={preference.highContrast} onToggleSharedDevice={(s) => setSessionState({ session: sessionState.session, sharedDevice: s })} onRequestOtp={handleRequestOtp} onVerifyOtp={handleVerifyOtp} onLogout={() => setSessionState({ session: null, sharedDevice: false })} />
        )}
      </main>
    </div>
  );
}

const rootEl = document.getElementById('root');
if (rootEl) ReactDom.createRoot(rootEl).render(<MotesbrygganMain />);
