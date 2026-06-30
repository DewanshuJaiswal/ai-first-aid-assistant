import { useEffect, useState } from 'react';
import type { EmergencyCta, Language, Severity } from './types';
import { createTranslator } from './i18n';
import { createSession } from './services/api';
import { Chat } from './components/Chat';
import { QuickSelect } from './components/QuickSelect';
import { TriageWizard } from './components/TriageWizard';
import { HospitalMap } from './components/HospitalMap';
import { ImageUpload } from './components/ImageUpload';
import { EmergencyBanner } from './components/EmergencyBanner';

type Tab = 'chat' | 'triage' | 'locator' | 'image';

export default function App() {
  const [language, setLanguage] = useState<Language>('en');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('chat');
  const [activeCta, setActiveCta] = useState<EmergencyCta | null>(null);
  const [preset, setPreset] = useState<string | undefined>(undefined);

  const t = createTranslator(language);

  useEffect(() => {
    // Create a session on load; capture coordinates if the user allows it.
    const init = (coords?: { lat: number; lng: number }) => {
      createSession(language, coords)
        .then((s) => setSessionId(s.id))
        .catch(() => setSessionId(null));
    };
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => init({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => init(),
        { timeout: 5000 }
      );
    } else {
      init();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSeverity(s: Severity, cta: EmergencyCta | null) {
    // RED takes precedence and stays visible.
    if (s === 'red' && cta) setActiveCta(cta);
    else if (cta && !activeCta) setActiveCta(cta);
  }

  function handleQuickSelect(_id: string, label: string) {
    setTab('chat');
    setPreset(`Help, this is a ${label.toLowerCase()} emergency.`);
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-top">
          <div className="brand">
            <span className="logo">🚑</span>
            <div>
              <h1>{t('app_title')}</h1>
              <p>{t('app_subtitle')}</p>
            </div>
          </div>
          <div className="lang-toggle">
            <button className={language === 'en' ? 'active' : ''} onClick={() => setLanguage('en')}>
              EN
            </button>
            <button className={language === 'hi' ? 'active' : ''} onClick={() => setLanguage('hi')}>
              हिंदी
            </button>
          </div>
        </div>

        {activeCta && <EmergencyBanner cta={activeCta} t={t} />}

        <nav className="tabs">
          <button className={tab === 'chat' ? 'active' : ''} onClick={() => setTab('chat')}>
            💬 {t('tab_chat')}
          </button>
          <button className={tab === 'triage' ? 'active' : ''} onClick={() => setTab('triage')}>
            🧭 {t('tab_triage')}
          </button>
          <button className={tab === 'locator' ? 'active' : ''} onClick={() => setTab('locator')}>
            🏥 {t('tab_locator')}
          </button>
          <button className={tab === 'image' ? 'active' : ''} onClick={() => setTab('image')}>
            📷 {t('tab_image')}
          </button>
        </nav>
      </header>

      {tab === 'chat' && (
        <>
          {preset === undefined && <QuickSelect onSelect={handleQuickSelect} t={t} />}
          <Chat
            sessionId={sessionId}
            language={language}
            t={t}
            onSeverity={handleSeverity}
            presetMessage={preset}
            onPresetConsumed={() => setPreset(undefined)}
          />
        </>
      )}

      {tab === 'triage' && (
        <TriageWizard sessionId={sessionId} language={language} t={t} onSeverity={handleSeverity} />
      )}

      {tab === 'locator' && <HospitalMap t={t} />}

      {tab === 'image' && <ImageUpload sessionId={sessionId} t={t} onSeverity={handleSeverity} />}

      <div className="global-disclaimer">{t('disclaimer')}</div>
    </div>
  );
}
