import React from 'react';
import './Header.css';

export function Header({ serverOnline }) {
  return (
    <header className="header">
      <div className="header-inner">
        <div className="header-logo">
          <div className="logo-hex">
            <div className="logo-hex-ring" />
            <span className="logo-hex-text">DG</span>
          </div>
          <div>
            <span className="logo-name">DEEPGUARD</span>
            <span className="logo-sub">EVM · FORENSIC SYNTHETIC MEDIA DETECTOR</span>
          </div>
        </div>

        <div className="header-meta">
          <div className="meta-pill">
            <span className="meta-label">ENGINE</span>
            <span className="meta-value">Gemini 2.5 Flash</span>
          </div>
          <div className="meta-divider" />
          <div className="meta-pill">
            <span className="meta-label">METHOD</span>
            <span className="meta-value">rPPG + EVM</span>
          </div>
          <div className="meta-divider" />
          <div className="server-status" title={serverOnline === null ? 'Checking...' : serverOnline ? 'Backend online' : 'Backend offline'}>
            <div className={`status-dot ${serverOnline === true ? 'online' : serverOnline === false ? 'offline' : 'checking'}`} />
            <span className="status-label">
              {serverOnline === null ? 'CHECKING' : serverOnline ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
