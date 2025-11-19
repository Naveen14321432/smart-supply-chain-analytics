import React from 'react';

export default function LoadingSpinner({ size = 28 }) {
  const s = size;
  return (
    <div style={{ display:'inline-flex', alignItems:'center', justifyContent:'center', width: s, height: s }}>
      <svg viewBox="0 0 50 50" style={{ width: s, height: s }}>
        <circle cx="25" cy="25" r="20" fill="none" stroke="rgba(155,225,255,0.12)" strokeWidth="4" />
        <path d="M45 25a20 20 0 0 1-20 20" stroke="#60a5fa" strokeWidth="4" strokeLinecap="round" fill="none">
          <animateTransform attributeName="transform" type="rotate" from="0 25 25" to="360 25 25" dur="0.9s" repeatCount="indefinite" />
        </path>
      </svg>
    </div>
  );
}
